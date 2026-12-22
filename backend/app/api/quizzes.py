"""쪽지시험: 시작, 보기(이어 하기), 채점, 힌트, 다시 설명, 끝, 되묻기 답.

흐름 (약속 문서 'API 목록'):
1. 시작: 차시의 쪽지시험 문항을 모두 미리 판정 → 5문항을 골라 AI 학생이 풂
2. 아이가 한 문항씩 O/X로 채점 → 상태와 근거 공개
3. 맞음이 아니면 다시 설명 → 다시 판정 → AI 학생이 다시 풂 (최대 2번) → 다시 채점
4. 끝: 결과 요약. 처음부터 다 맞혔으면 AI 학생이 한 문항을 되묻고, 아이가 답함
"""

import asyncio
import random
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import exists, func, select
from sqlalchemy.orm import Session

from app.clock import now_kst, today_for
from app.db import get_db
from app.judging.finder import Finder
from app.judging.service import FinderUnavailable, Judged, prepare, run, save
from app.korean import fill
from app.judging.quotes import normalize
from app.models import (
    BoardSnapshot,
    Explanation,
    FixedLine,
    HintUse,
    Judgement,
    Keyword,
    LlmCall,
    Misconception,
    Question,
    QuestionRelation,
    Quiz,
    QuizAnswer,
    QuizItem,
    QuizRoundConfig,
    Student,
    TeachingSession,
)
from app.models.enums import (
    AnswerState,
    ChildMark,
    ExplanationPurpose,
    JudgementState,
    JudgementTrigger,
    LlmRole,
    QuestionPurpose,
    QuizStatus,
)
from app.quiz.llms import Llms, get_llms
from app.quiz.picking import forget_count, pick_forgotten, pick_questions
from app.quiz.speaker import Speaker, Spoken, same_answer, speak
from app.schemas import (
    Evidence,
    ExplanationCreate,
    FollowupAnswered,
    FollowupOut,
    HintOut,
    MarkIn,
    MarkResult,
    QuizFinished,
    QuizItemOut,
    QuizOut,
    QuizResultItem,
    QuizScheduled,
)

quizzes = APIRouter(prefix="/quizzes", tags=["쪽지시험"])
items = APIRouter(prefix="/quiz-items", tags=["쪽지시험"])

MAX_RE_EXPLAIN = 2  # 다시 설명은 문항마다 2번까지 (attempt_no 1, 2)
MAX_HINTS = 3  # 힌트는 시험 한 번에 3번까지

FALLBACK_HINT = "판서를 처음부터 천천히 다시 따라가 볼래?"
FORGOT_SITUATION = "쪽지시험: 잊은 문항의 결과 공개 후"
FORGOT_LINE = "배웠는데 잊어버렸어요."
FOLLOWUP_SITUATION = "쪽지시험: 처음부터 다 맞힘"
FOLLOWUP_LINE = "저 다 맞았어요! 근데 {번호}번은 왜 그런 거예요?"


# ── 찾기 도우미 ─────────────────────────────────────────


def _get_quiz(db: Session, quiz_id: int, *, lock: bool = False) -> Quiz:
    quiz = db.get(Quiz, quiz_id, with_for_update=lock)
    if quiz is None:
        raise HTTPException(404, "쪽지시험을 찾을 수 없습니다.")
    return quiz


def _get_item(db: Session, item_id: int) -> tuple[QuizItem, Quiz]:
    """문항과 그 시험. 같은 시험을 바꾸는 요청이 겹치지 않게 시험을 잠급니다."""
    item = db.get(QuizItem, item_id)
    if item is None:
        raise HTTPException(404, "쪽지시험 문항을 찾을 수 없습니다.")
    quiz = _get_quiz(db, item.quiz_id, lock=True)
    if quiz.status != QuizStatus.IN_PROGRESS:
        raise HTTPException(409, "진행 중인 쪽지시험이 아닙니다.")
    return item, quiz


def _latest(db: Session, item_id: int) -> QuizAnswer:
    return db.scalar(
        select(QuizAnswer)
        .where(QuizAnswer.quiz_item_id == item_id)
        .order_by(QuizAnswer.attempt_no.desc())
        .limit(1)
    )


def _misconception(db: Session, question_id: str) -> Misconception | None:
    return db.scalar(
        select(Misconception).where(Misconception.question_id == question_id).order_by(Misconception.id).limit(1)
    )


def _fixed_line(db: Session, situation: str, default: str) -> str:
    text = db.scalar(select(FixedLine.text).where(FixedLine.situation == situation).limit(1))
    return text or default


def _items(db: Session, quiz_id: int) -> list[QuizItem]:
    return list(db.scalars(select(QuizItem).where(QuizItem.quiz_id == quiz_id).order_by(QuizItem.position)))


def _hints_used(db: Session, quiz_id: int) -> int:
    return db.scalar(
        select(func.count()).select_from(HintUse).join(QuizItem).where(QuizItem.quiz_id == quiz_id)
    )


def _log_speaker(db: Session, spoken: Spoken, speaker: Speaker | None) -> int | None:
    """말하는 LLM을 불렀으면 호출 기록을 남기고 그 id를 돌려줍니다."""
    call = spoken.call
    if call is None:
        return None
    response = call.response or {}
    row = LlmCall(
        role=LlmRole.SPEAKER,
        model=str(response.get("model") or getattr(speaker, "model", "unknown")),
        prompt_version=str(response.get("prompt_version") or getattr(speaker, "prompt_version", "unknown")),
        request=spoken.request,
        response=call.response if call.response is not None else {"error": call.error},
        latency_ms=call.latency_ms,
        status=call.status,
        retry_count=call.retry_count,
    )
    db.add(row)
    db.flush()
    return row.id


# ── 응답 만들기 ─────────────────────────────────────────


def _evidence(judgement: Judgement | None) -> list[Evidence]:
    if judgement is None:
        return []
    return [
        Evidence(
            kind=e["kind"],
            source="speech" if str(e.get("statement_id", "")).startswith("e") else "board",
            text=e["text"],
        )
        for e in judgement.evidence
    ]


def _mark_result(db: Session, question: Question, answer: QuizAnswer, *, finished: bool) -> MarkResult:
    ai_correct = same_answer(answer.ai_answer, question.answer)
    solved = answer.state == AnswerState.CORRECT
    left = 0 if (solved or finished) else MAX_RE_EXPLAIN - answer.attempt_no
    gave_up = not solved and left == 0  # 다시 설명을 다 썼거나 시험이 끝남 → 정답 공개
    return MarkResult(
        attempt_no=answer.attempt_no,
        mark=answer.child_mark,
        ai_correct=ai_correct,
        mark_correct=bool(answer.mark_correct),
        state=answer.state,
        evidence=_evidence(db.get(Judgement, answer.judgement_id) if answer.judgement_id else None),
        ai_line=_fixed_line(db, FORGOT_SITUATION, FORGOT_LINE) if answer.state == AnswerState.FORGOTTEN else None,
        can_re_explain=left > 0,
        re_explains_left=left,
        correct_answer=question.answer if (ai_correct or solved or gave_up) else None,
        answer_reason=question.answer_reason if (solved or gave_up) else None,
    )


def _item_out(db: Session, item: QuizItem, *, finished: bool = False) -> QuizItemOut:
    question = db.get(Question, item.question_id)
    answer = _latest(db, item.id)
    hint = db.scalar(select(HintUse.shown_text).where(HintUse.quiz_item_id == item.id).limit(1))
    return QuizItemOut(
        item_id=item.id,
        position=item.position,
        prompt=question.prompt,
        qtype=question.qtype,
        choices=question.choices,
        attempt_no=answer.attempt_no,
        ai_answer=answer.ai_answer,
        ai_reason=answer.ai_reason,
        result=_mark_result(db, question, answer, finished=finished) if answer.child_mark else None,
        hint=hint,
    )


def _followup_out(db: Session, quiz: Quiz) -> FollowupOut | None:
    item = db.scalar(select(QuizItem).where(QuizItem.quiz_id == quiz.id, QuizItem.is_followup.is_(True)))
    if item is None:
        return None
    answered = db.scalar(
        select(exists().where(Explanation.quiz_item_id == item.id, Explanation.purpose == ExplanationPurpose.FOLLOWUP))
    )
    line = fill(_fixed_line(db, FOLLOWUP_SITUATION, FOLLOWUP_LINE), 번호=str(item.position))
    return FollowupOut(item_id=item.id, position=item.position, line=line, answered=bool(answered))


def _quiz_out(db: Session, quiz: Quiz) -> QuizOut:
    session = db.get(TeachingSession, quiz.session_id)
    finished = quiz.status == QuizStatus.DONE
    return QuizOut(
        quiz_id=quiz.id,
        session_id=quiz.session_id,
        lesson_id=session.lesson_id,
        round_no=quiz.round_no,
        due_date=quiz.due_date,
        status=quiz.status,
        hints_left=MAX_HINTS - _hints_used(db, quiz.id),
        items=[_item_out(db, item, finished=finished) for item in _items(db, quiz.id)],
        followup=_followup_out(db, quiz) if finished else None,
    )


# ── 판정과 풀이 ─────────────────────────────────────────


async def _run_all(prepared: list, finder: Finder) -> list[Judged]:
    return await asyncio.gather(*(run(p, finder) for p in prepared))


async def _speak_all(jobs: list[tuple], speaker: Speaker | None) -> list[Spoken]:
    return await asyncio.gather(*(speak(q, state, ev, mis, speaker) for q, state, ev, mis in jobs))


def _judgeable_questions(db: Session, lesson_id: str) -> list[str]:
    """쪽지시험용이고 '필요한 관계'가 있는 문항. 기본 문제는 쪽지시험에 나오지 않습니다."""
    return list(
        db.scalars(
            select(Question.id)
            .where(
                Question.lesson_id == lesson_id,
                Question.purpose == QuestionPurpose.QUIZ,
                exists().where(QuestionRelation.question_id == Question.id),
            )
            .order_by(Question.id)
        )
    )


# ── API ───────────────────────────────────────────────


@quizzes.get("/{quiz_id}", response_model=QuizOut)
def read_quiz(quiz_id: int, db: Session = Depends(get_db)) -> QuizOut:
    """이어 하기: 시험 상태와 문항들. 채점한 문항은 공개 내용까지 함께 돌려줍니다."""
    return _quiz_out(db, _get_quiz(db, quiz_id))


@quizzes.post("/{quiz_id}/start", response_model=QuizOut)
def start_quiz(quiz_id: int, db: Session = Depends(get_db), llms: Llms = Depends(get_llms)) -> QuizOut:
    """시험 시작: 모든 문항을 미리 판정하고, 문항을 골라 AI 학생이 풉니다. 이미 시작했으면 그대로 돌려줍니다.

    응답에는 정답과 AI 학생의 상태를 넣지 않습니다. 아이가 채점한 뒤에 공개합니다.
    """
    quiz = _get_quiz(db, quiz_id, lock=True)
    if quiz.status != QuizStatus.SCHEDULED:
        return _quiz_out(db, quiz)

    session = db.get(TeachingSession, quiz.session_id)
    student = db.get(Student, session.student_id)
    if quiz.due_date > today_for(student.day_offset):
        raise HTTPException(409, f"{quiz.due_date}부터 볼 수 있는 쪽지시험입니다.")
    config = db.get(QuizRoundConfig, quiz.round_no)
    question_ids = _judgeable_questions(db, session.lesson_id)
    if not question_ids:
        raise HTTPException(409, "이 차시에는 쪽지시험 문항이 없습니다.")

    # 1. 모든 문항 미리 판정 (찾는 LLM은 동시에 부름)
    finder = llms.finder_for(db, session.lesson_id)
    prepared = [prepare(db, session_id=session.id, question_id=q) for q in question_ids]
    judgements: dict[str, Judgement] = {}
    for judged in asyncio.run(_run_all(prepared, finder)):
        try:
            judgement = save(db, judged, quiz_id=quiz.id, trigger=JudgementTrigger.PRE_JUDGE, finder=finder)
        except FinderUnavailable:
            continue  # 판정하지 못한 문항은 이번 시험에 내지 않습니다
        judgements[judged.prepared.question_id] = judgement
    if not judgements:
        db.commit()  # LLM 호출 기록은 남깁니다
        raise HTTPException(503, "AI 학생이 지금 시험을 볼 수 없어요. 잠시 뒤에 다시 시작해 주세요.")

    # 2. 문항 고르기와 잊을 문항 고르기
    rng = random.Random(quiz.id)
    used_before = set(
        db.scalars(
            select(QuizItem.question_id)
            .join(Quiz)
            .where(Quiz.session_id == session.id, Quiz.id != quiz.id)
        )
    )
    states = {q: j.state for q, j in judgements.items()}
    chosen = pick_questions(states, count=config.question_count, used_before=used_before, rng=rng)
    misconceptions = {q: _misconception(db, q) for q in chosen}
    forgotten = pick_forgotten(
        [q for q in chosen if states[q] == JudgementState.CORRECT and misconceptions[q] is not None],
        count=forget_count(config.forget_rate, len(chosen)),
        rng=rng,
    )

    # 3. AI 학생이 풀기
    questions = {q: db.get(Question, q) for q in chosen}
    answer_states = {
        q: AnswerState.FORGOTTEN if q in forgotten else AnswerState(states[q].value) for q in chosen
    }
    spoken = asyncio.run(
        _speak_all(
            [(questions[q], answer_states[q], judgements[q].evidence, misconceptions[q]) for q in chosen],
            llms.speaker,
        )
    )
    for position, (q, said) in enumerate(zip(chosen, spoken, strict=True), start=1):
        item = QuizItem(
            quiz_id=quiz.id,
            question_id=q,
            position=position,
            is_forgotten=q in forgotten,
            misconception_id=misconceptions[q].id if q in forgotten else None,
        )
        db.add(item)
        db.flush()
        db.add(
            QuizAnswer(
                quiz_item_id=item.id,
                attempt_no=0,
                judgement_id=judgements[q].id,
                state=answer_states[q],
                ai_answer=said.answer,
                ai_reason=said.reason,
                speaker_call_id=_log_speaker(db, said, llms.speaker),
                used_fallback=said.used_fallback,
            )
        )

    quiz.status = QuizStatus.IN_PROGRESS
    quiz.started_at = now_kst()
    db.commit()
    return _quiz_out(db, quiz)


@items.post("/{item_id}/mark", response_model=MarkResult)
def mark_item(item_id: int, body: MarkIn, db: Session = Depends(get_db)) -> MarkResult:
    """아이가 AI 학생의 답을 O/X로 채점합니다. 풀이 한 번에 한 번만 채점할 수 있습니다."""
    item, _ = _get_item(db, item_id)
    answer = _latest(db, item.id)
    if answer.child_mark is not None:
        raise HTTPException(409, "이미 채점한 풀이입니다. 다시 설명하면 AI 학생이 새로 풀어요.")
    question = db.get(Question, item.question_id)
    ai_correct = same_answer(answer.ai_answer, question.answer)
    answer.child_mark = body.mark
    answer.mark_correct = (body.mark == ChildMark.O) == ai_correct
    answer.revealed_at = now_kst()
    db.commit()
    return _mark_result(db, question, answer, finished=False)


@items.post("/{item_id}/hints", response_model=HintOut)
def use_hint(item_id: int, db: Session = Depends(get_db)) -> HintOut:
    """힌트 하나 보기. 시험 한 번에 3번까지이고, 같은 문항은 다시 눌러도 횟수가 줄지 않습니다."""
    item, quiz = _get_item(db, item_id)
    used = _hints_used(db, quiz.id)
    seen = db.scalar(select(HintUse).where(HintUse.quiz_item_id == item.id).limit(1))
    if seen is not None:
        return HintOut(hint_no=seen.hint_no, text=seen.shown_text, hints_left=MAX_HINTS - used)
    if used >= MAX_HINTS:
        raise HTTPException(409, f"힌트는 시험 한 번에 {MAX_HINTS}번까지 볼 수 있어요.")

    session = db.get(TeachingSession, quiz.session_id)
    text = _hint_text(db, db.get(Question, item.question_id), session)
    db.add(HintUse(quiz_item_id=item.id, hint_no=used + 1, shown_text=text))
    db.commit()
    return HintOut(hint_no=used + 1, text=text, hints_left=MAX_HINTS - used - 1)


def _hint_text(db: Session, question: Question, session: TeachingSession) -> str:
    """힌트 문장. {단어}는 아이가 그 카드를 만들었을 때만 아이가 쓴 카드 글자로 채웁니다 (시트 0 안내)."""
    template = (question.hint_template or "").strip()
    if not template:
        return FALLBACK_HINT
    if "{단어}" not in template:
        return template
    keyword = (question.hint_keyword or "").strip()
    aliases = db.scalar(
        select(Keyword.aliases).where(Keyword.lesson_id == session.lesson_id, Keyword.word == keyword)
    )
    terms = {normalize(t) for t in (keyword, *(aliases or [])) if t}
    board = db.scalar(
        select(BoardSnapshot.data)
        .where(BoardSnapshot.session_id == session.id)
        .order_by(BoardSnapshot.version.desc())
        .limit(1)
    )
    for card in (board or {}).get("cards", []):
        text = (card.get("text") or "").strip()
        if text and normalize(text) in terms:
            return fill(template, 단어=text)
    return FALLBACK_HINT


@items.post("/{item_id}/re-explain", response_model=QuizItemOut)
def re_explain(
    item_id: int, body: ExplanationCreate, db: Session = Depends(get_db), llms: Llms = Depends(get_llms)
) -> QuizItemOut:
    """다시 설명 → 다시 판정 → AI 학생이 다시 풂. 채점한 뒤, 맞음이 아닐 때, 문항마다 2번까지 할 수 있습니다.

    잊은 문항은 이 문항에 한 다시 설명만 보고 판정합니다 (PRD 4-2).
    """
    item, quiz = _get_item(db, item_id)
    answer = _latest(db, item.id)
    if answer.child_mark is None:
        raise HTTPException(409, "먼저 AI 학생의 답을 채점해 주세요.")
    if answer.state == AnswerState.CORRECT:
        raise HTTPException(409, "AI 학생이 이미 맞힌 문항입니다.")
    if answer.attempt_no >= MAX_RE_EXPLAIN:
        raise HTTPException(409, f"다시 설명은 문항마다 {MAX_RE_EXPLAIN}번까지 할 수 있어요.")

    session = db.get(TeachingSession, quiz.session_id)
    explanation = Explanation(
        session_id=session.id,
        quiz_item_id=item.id,
        purpose=ExplanationPurpose.RE_EXPLAIN,
        input_type=body.input_type,
        raw_text=body.raw_text,
        corrected_text=body.corrected_text,
        final_text=body.final_text.strip(),
    )
    db.add(explanation)
    db.flush()

    only = None
    if item.is_forgotten:
        only = list(
            db.scalars(
                select(Explanation.id).where(
                    Explanation.quiz_item_id == item.id, Explanation.purpose == ExplanationPurpose.RE_EXPLAIN
                )
            )
        )
    finder = llms.finder_for(db, session.lesson_id)
    prepared = prepare(db, session_id=session.id, question_id=item.question_id, only_explanation_ids=only)
    judged = asyncio.run(run(prepared, finder))
    try:
        judgement = save(db, judged, quiz_id=quiz.id, trigger=JudgementTrigger.RE_EXPLAIN, finder=finder)
    except FinderUnavailable:
        db.delete(explanation)  # 같은 설명을 다시 보낼 수 있게 설명은 지우고, LLM 호출 기록만 남깁니다
        db.commit()
        raise HTTPException(503, "AI 학생이 지금 설명을 듣지 못했어요. 다시 보내 주세요.") from None

    question = db.get(Question, item.question_id)
    state = AnswerState(judgement.state.value)
    said = asyncio.run(speak(question, state, judgement.evidence, _misconception(db, question.id), llms.speaker))
    db.add(
        QuizAnswer(
            quiz_item_id=item.id,
            attempt_no=answer.attempt_no + 1,
            judgement_id=judgement.id,
            explanation_id=explanation.id,
            state=state,
            ai_answer=said.answer,
            ai_reason=said.reason,
            speaker_call_id=_log_speaker(db, said, llms.speaker),
            used_fallback=said.used_fallback,
        )
    )
    db.commit()
    return _item_out(db, item)


@quizzes.post("/{quiz_id}/finish", response_model=QuizFinished)
def finish_quiz(quiz_id: int, db: Session = Depends(get_db)) -> QuizFinished:
    """시험 끝: 결과 요약과 다음 회차 예약. 처음부터 다 맞혔으면 AI 학생이 되물을 문항을 정합니다.

    모든 문항의 마지막 풀이를 채점해야 끝낼 수 있습니다. 이미 끝났으면 같은 결과를 돌려줍니다.
    """
    quiz = _get_quiz(db, quiz_id, lock=True)
    if quiz.status == QuizStatus.SCHEDULED:
        raise HTTPException(409, "아직 시작하지 않은 쪽지시험입니다.")

    quiz_items = _items(db, quiz.id)
    if quiz.status == QuizStatus.IN_PROGRESS:
        latest = {item.id: _latest(db, item.id) for item in quiz_items}
        unmarked = [str(item.position) for item in quiz_items if latest[item.id].child_mark is None]
        if unmarked:
            raise HTTPException(409, f"아직 채점하지 않은 문항이 있어요: {', '.join(unmarked)}번")
        for item in quiz_items:
            item.final_state = latest[item.id].state
        if quiz_items and all(
            latest[i.id].attempt_no == 0 and latest[i.id].state == AnswerState.CORRECT for i in quiz_items
        ):
            random.Random(quiz.id).choice(quiz_items).is_followup = True
        quiz.status = QuizStatus.DONE
        quiz.finished_at = now_kst()
        _schedule_next_round(db, quiz)
        db.commit()

    results = []
    for item in quiz_items:
        question = db.get(Question, item.question_id)
        answers = list(
            db.scalars(select(QuizAnswer).where(QuizAnswer.quiz_item_id == item.id).order_by(QuizAnswer.attempt_no))
        )
        results.append(
            QuizResultItem(
                item_id=item.id,
                position=item.position,
                prompt=question.prompt,
                first_state=answers[0].state,
                final_state=item.final_state,
                re_explains=len(answers) - 1,
                mark_correct=answers[-1].mark_correct,
                correct_answer=question.answer,
                answer_reason=question.answer_reason,
            )
        )
    next_quiz = db.scalar(select(Quiz).where(Quiz.session_id == quiz.session_id, Quiz.round_no == quiz.round_no + 1))
    followup = _followup_out(db, quiz)
    return QuizFinished(
        quiz_id=quiz.id,
        status=quiz.status,
        items=results,
        all_correct_first_try=followup is not None,
        followup=followup,
        next_quiz=QuizScheduled.model_validate(next_quiz) if next_quiz else None,
    )


def _schedule_next_round(db: Session, quiz: Quiz) -> None:
    """다음 회차(7일·30일 뒤)를 예약합니다. 날짜는 수업한 날 기준입니다."""
    this_round = db.get(QuizRoundConfig, quiz.round_no)
    next_round = db.get(QuizRoundConfig, quiz.round_no + 1)
    if next_round is None:
        return
    already = db.scalar(
        select(exists().where(Quiz.session_id == quiz.session_id, Quiz.round_no == next_round.round_no))
    )
    if already:
        return
    lesson_day = quiz.due_date - timedelta(days=this_round.day_after)
    db.add(
        Quiz(
            session_id=quiz.session_id,
            round_no=next_round.round_no,
            due_date=lesson_day + timedelta(days=next_round.day_after),
        )
    )
    db.flush()


@quizzes.post("/{quiz_id}/followup", status_code=201, response_model=FollowupAnswered)
def answer_followup(
    quiz_id: int, body: ExplanationCreate, db: Session = Depends(get_db), llms: Llms = Depends(get_llms)
) -> FollowupAnswered:
    """AI 학생이 되물은 질문("근데 3번은 왜 그런 거예요?")에 대한 아이의 답을 저장하고 판정해 둡니다."""
    quiz = _get_quiz(db, quiz_id, lock=True)
    if quiz.status != QuizStatus.DONE:
        raise HTTPException(409, "쪽지시험을 끝낸 뒤에 답할 수 있어요.")
    item = db.scalar(select(QuizItem).where(QuizItem.quiz_id == quiz.id, QuizItem.is_followup.is_(True)))
    if item is None:
        raise HTTPException(409, "AI 학생이 되물은 질문이 없습니다.")
    answered = db.scalar(
        select(exists().where(Explanation.quiz_item_id == item.id, Explanation.purpose == ExplanationPurpose.FOLLOWUP))
    )
    if answered:
        raise HTTPException(409, "이미 답했습니다.")

    session = db.get(TeachingSession, quiz.session_id)
    explanation = Explanation(
        session_id=session.id,
        quiz_item_id=item.id,
        purpose=ExplanationPurpose.FOLLOWUP,
        input_type=body.input_type,
        raw_text=body.raw_text,
        corrected_text=body.corrected_text,
        final_text=body.final_text.strip(),
    )
    db.add(explanation)
    db.flush()

    finder = llms.finder_for(db, session.lesson_id)
    prepared = prepare(db, session_id=session.id, question_id=item.question_id)
    judged = asyncio.run(run(prepared, finder))
    try:
        state = save(db, judged, quiz_id=quiz.id, trigger=JudgementTrigger.FOLLOWUP, finder=finder).state
    except FinderUnavailable:
        state = None  # 답은 저장되었으니 판정 실패는 기록만 남깁니다
    db.commit()
    return FollowupAnswered(explanation_id=explanation.id, state=state)
