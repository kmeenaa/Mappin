"""기본 문제와 쪽지시험: 시작, 보기(이어 하기), 채점, 힌트, 다시 설명, 끝, 되묻기 답.

두 가지 시험이 같은 API를 씁니다 (app/quiz/rounds.py).
- 기본 문제(0회차, 수업 날): AI 학생이 풀면 아이가 O/X로 채점 → 결과 공개
- 쪽지시험(1~3회차, 1일·7일·30일 뒤): 시작하면 채점된 채로 결과가 공개됨

흐름:
1. 시작: 문항을 모두 미리 판정 → 문항을 골라 AI 학생이 풂
2. (기본 문제만) 아이가 한 문항씩 O/X로 채점
3. 맞음이 아니면 다시 설명 → 다시 판정 → AI 학생이 다시 풂 (최대 2번).
   다시 설명할 때 힌트를 1단계(판서 다시 보기) → 2단계(개념 설명) 순서로 열 수 있음.
   판정 근거(아이의 말)와 정답 이유는 다시 설명이 끝난 뒤에 공개
4. 끝: 결과 요약과 통과 여부. 쪽지시험을 처음부터 다 맞혔으면 AI 학생이 한 문항을 되묻고, 아이가 답함

망각(PRD 3-7): 쪽지시험을 시작할 때 '몇 회차 + 앞에서 건너뛴 회차'로 망각률을 찾아(forget_rule),
틀릴 개수를 정하고 이미 틀리는 문항을 뺀 만큼만 맞힌 문항을 일부러 틀리게 합니다.
놓친 시험은 건너뛰거나(skip) 날짜를 옮길(postpone) 수 있고, 안 본 채 다음 회차를 시작하면 건너뛴 것으로 칩니다.
"""

import asyncio
import random
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import exists, select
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
    ForgetRule,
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
    JudgementTrigger,
    LlmRole,
    QuestionPurpose,
    QuizStatus,
)
from app.quiz.llms import Llms, get_llms
from app.quiz.picking import forget_count, missed_key, pick_forgotten, pick_questions
from app.quiz.rounds import FIRST_ROUND, REVISIT_ROUND, child_marks
from app.quiz.speaker import Speaker, Spoken, same_answer, speak
from app.schemas import (
    Evidence,
    ExplanationCreate,
    FollowupAnswered,
    FollowupOut,
    HintIn,
    HintOut,
    HintShown,
    MarkIn,
    MarkResult,
    PostponeIn,
    QuizFinished,
    QuizItemOut,
    QuizOut,
    QuizResultItem,
    QuizScheduled,
)

quizzes = APIRouter(prefix="/quizzes", tags=["쪽지시험"])
items = APIRouter(prefix="/quiz-items", tags=["쪽지시험"])

MAX_RE_EXPLAIN = 2  # 다시 설명은 문항마다 2번까지 (attempt_no 1, 2)
CONCEPT_STEP = 2  # 힌트 2단계 = 개념 설명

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


def _get_item(db: Session, item_id: int, *, followup_ok: bool = False) -> tuple[QuizItem, Quiz]:
    """문항과 그 시험. 같은 시험을 바꾸는 요청이 겹치지 않게 시험을 잠급니다.

    followup_ok: 끝난 시험의 되묻기 문항도 받습니다 (되묻기 힌트).
    """
    item = db.get(QuizItem, item_id)
    if item is None:
        raise HTTPException(404, "쪽지시험 문항을 찾을 수 없습니다.")
    quiz = _get_quiz(db, item.quiz_id, lock=True)
    if quiz.status == QuizStatus.IN_PROGRESS:
        return item, quiz
    if followup_ok and quiz.status == QuizStatus.DONE and item.is_followup:
        return item, quiz
    raise HTTPException(409, "진행 중인 쪽지시험이 아닙니다.")


def _today(db: Session, quiz: Quiz):
    """이 시험을 보는 학생의 오늘 (날짜 건너뛰기 반영)"""
    session = db.get(TeachingSession, quiz.session_id)
    return today_for(db.get(Student, session.student_id).day_offset)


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


def _revealed(db: Session, item: QuizItem, quiz: Quiz) -> QuizAnswer | None:
    """아이에게 결과가 공개된 마지막 풀이. 쪽지시험은 마지막 풀이, 기본 문제는 아이가 채점한 마지막 풀이."""
    query = select(QuizAnswer).where(QuizAnswer.quiz_item_id == item.id)
    if child_marks(quiz.round_no):
        query = query.where(QuizAnswer.child_mark.is_not(None))
    return db.scalar(query.order_by(QuizAnswer.attempt_no.desc()).limit(1))


def _hints_seen(db: Session, item_id: int) -> list[HintUse]:
    return list(db.scalars(select(HintUse).where(HintUse.quiz_item_id == item_id).order_by(HintUse.hint_no)))


def _hint_steps(question: Question) -> int:
    """1 = 판서 다시 보기만, 2 = 개념 설명까지 (기획팀이 개념 설명을 써 둔 문항)"""
    return CONCEPT_STEP if (question.concept_explanation or "").strip() else 1


def _needs_re_explain(answer: QuizAnswer | None) -> bool:
    return answer is not None and answer.state != AnswerState.CORRECT


def _followup_answered(db: Session, item: QuizItem) -> bool:
    return bool(
        db.scalar(
            select(
                exists().where(
                    Explanation.quiz_item_id == item.id, Explanation.purpose == ExplanationPurpose.FOLLOWUP
                )
            )
        )
    )


def _wrong_before(db: Session, quiz: Quiz) -> set[str]:
    """이 수업의 다른 시험에서 AI 학생이 처음에 틀렸던(모름·틀림) 문항. 일부러 틀린(잊음) 문항은 빠집니다."""
    return set(
        db.scalars(
            select(QuizItem.question_id)
            .join(Quiz, Quiz.id == QuizItem.quiz_id)
            .join(QuizAnswer, QuizAnswer.quiz_item_id == QuizItem.id)
            .where(
                Quiz.session_id == quiz.session_id,
                Quiz.id != quiz.id,
                QuizAnswer.attempt_no == 0,
                QuizAnswer.state.in_([AnswerState.WRONG, AnswerState.UNKNOWN]),
            )
        )
    )


def _skip_missed_rounds(db: Session, quiz: Quiz) -> list[int]:
    """앞 회차 중 안 본 것을 건너뛴 것으로 바꾸고, 건너뛴 회차 번호를 돌려줍니다 (PRD 3-7).

    시작하지 않은 앞 회차만 건너뜀이 됩니다. 시작했으면 다 끝내지 않았어도 본 것으로 칩니다.
    """
    missed = []
    earlier = db.scalars(
        select(Quiz).where(
            Quiz.session_id == quiz.session_id, Quiz.round_no >= FIRST_ROUND, Quiz.round_no < quiz.round_no
        )
    )
    for prev in earlier:
        if prev.status == QuizStatus.SCHEDULED:
            prev.status = QuizStatus.SKIPPED
        if prev.status == QuizStatus.SKIPPED:
            missed.append(prev.round_no)
    return missed


def _forget_rate(db: Session, round_no: int, missed: list[int]) -> Decimal:
    rule = db.get(ForgetRule, (round_no, missed_key(missed)))
    return rule.rate if rule is not None else Decimal(0)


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
        mark_correct=answer.mark_correct,
        state=answer.state,
        # 근거는 정답 이유처럼 맞음이 되었거나 다시 설명이 끝난 뒤에 공개합니다 (판서를 숨긴 채 다시 설명하게)
        evidence=_evidence(db.get(Judgement, answer.judgement_id) if answer.judgement_id else None)
        if (solved or gave_up)
        else [],
        ai_line=_fixed_line(db, FORGOT_SITUATION, FORGOT_LINE) if answer.state == AnswerState.FORGOTTEN else None,
        can_re_explain=left > 0,
        re_explains_left=left,
        correct_answer=question.answer if (ai_correct or solved or gave_up) else None,
        answer_reason=question.answer_reason if (solved or gave_up) else None,
    )


def _item_out(db: Session, item: QuizItem, quiz: Quiz) -> QuizItemOut:
    question = db.get(Question, item.question_id)
    answer = _latest(db, item.id)
    finished = quiz.status == QuizStatus.DONE
    shown = answer.child_mark is not None or not child_marks(quiz.round_no)
    seen = _hints_seen(db, item.id)
    steps = _hint_steps(question)
    can_hint = (
        not finished and len(seen) < steps and _needs_re_explain(_revealed(db, item, quiz))
    )
    return QuizItemOut(
        item_id=item.id,
        position=item.position,
        prompt=question.prompt,
        qtype=question.qtype,
        choices=question.choices,
        attempt_no=answer.attempt_no,
        ai_answer=answer.ai_answer,
        ai_reason=answer.ai_reason,
        result=_mark_result(db, question, answer, finished=finished) if shown else None,
        hints=[HintShown(step=h.hint_no, text=h.shown_text) for h in seen],
        can_hint=can_hint,
        hint_steps=steps,
    )


def _followup_out(db: Session, quiz: Quiz) -> FollowupOut | None:
    item = db.scalar(select(QuizItem).where(QuizItem.quiz_id == quiz.id, QuizItem.is_followup.is_(True)))
    if item is None:
        return None
    answered = _followup_answered(db, item)
    seen = _hints_seen(db, item.id)
    steps = _hint_steps(db.get(Question, item.question_id))
    line = fill(_fixed_line(db, FOLLOWUP_SITUATION, FOLLOWUP_LINE), 번호=str(item.position))
    return FollowupOut(
        item_id=item.id,
        position=item.position,
        line=line,
        answered=answered,
        hints=[HintShown(step=h.hint_no, text=h.shown_text) for h in seen],
        can_hint=not answered and len(seen) < steps,
        hint_steps=steps,
    )


def _pick_followup(db: Session, quiz: Quiz, quiz_items: list[QuizItem]) -> QuizItem:
    """되물을 문항: 전에 틀렸던 내용(같은 관계)과 관련된 문항을 먼저, 없으면 아무 문항 (PRD 3-7)."""
    wrong = _wrong_before(db, quiz)
    wrong_relations = set(
        db.scalars(select(QuestionRelation.relation_id).where(QuestionRelation.question_id.in_(wrong)))
    ) if wrong else set()
    related = [
        item
        for item in quiz_items
        if item.question_id in wrong
        or wrong_relations & set(
            db.scalars(select(QuestionRelation.relation_id).where(QuestionRelation.question_id == item.question_id))
        )
    ]
    return random.Random(quiz.id).choice(related or quiz_items)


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
        items=[_item_out(db, item, quiz) for item in _items(db, quiz.id)],
        followup=_followup_out(db, quiz) if finished else None,
    )


# ── 판정과 풀이 ─────────────────────────────────────────


async def _run_all(prepared: list, finder: Finder) -> list[Judged]:
    return await asyncio.gather(*(run(p, finder) for p in prepared))


async def _speak_all(jobs: list[tuple], speaker: Speaker | None) -> list[Spoken]:
    return await asyncio.gather(*(speak(q, state, ev, mis, speaker) for q, state, ev, mis in jobs))


def _judgeable_questions(db: Session, lesson_id: str, purpose: QuestionPurpose) -> list[str]:
    """이 시험에 낼 수 있는 문항: 용도가 맞고 '필요한 관계'가 있는 문항.

    기본 문제 시험에는 기본 문제만, 쪽지시험에는 쪽지 시험 문항만 나옵니다.
    """
    return list(
        db.scalars(
            select(Question.id)
            .where(
                Question.lesson_id == lesson_id,
                Question.purpose == purpose,
                exists().where(QuestionRelation.question_id == Question.id),
            )
            .order_by(Question.id)
        )
    )


# ── API ───────────────────────────────────────────────


@quizzes.get("/{quiz_id}", response_model=QuizOut)
def read_quiz(quiz_id: int, db: Session = Depends(get_db)) -> QuizOut:
    """이어 하기: 시험 상태와 문항들. 공개된 채점 결과와 본 힌트까지 함께 돌려줍니다."""
    return _quiz_out(db, _get_quiz(db, quiz_id))


@quizzes.post("/{quiz_id}/start", response_model=QuizOut)
def start_quiz(quiz_id: int, db: Session = Depends(get_db), llms: Llms = Depends(get_llms)) -> QuizOut:
    """시험 시작: 모든 문항을 미리 판정하고, 문항을 골라 AI 학생이 풉니다. 이미 시작했으면 그대로 돌려줍니다.

    기본 문제는 아이가 채점한 뒤에 결과를 공개하고, 쪽지시험은 처음부터 채점 결과를 함께 돌려줍니다.
    틀린 문항의 정답은 어느 쪽이든 다시 설명이 끝난 뒤(또는 시험이 끝난 뒤)에 공개합니다.
    """
    quiz = _get_quiz(db, quiz_id, lock=True)
    if quiz.status == QuizStatus.SKIPPED:
        raise HTTPException(409, "건너뛴 쪽지시험입니다.")
    if quiz.status != QuizStatus.SCHEDULED:
        return _quiz_out(db, quiz)

    session = db.get(TeachingSession, quiz.session_id)
    if quiz.due_date > _today(db, quiz):
        raise HTTPException(409, f"{quiz.due_date}부터 볼 수 있는 쪽지시험입니다.")
    config = db.get(QuizRoundConfig, quiz.round_no)
    is_basic = child_marks(quiz.round_no)
    purpose = QuestionPurpose.BASIC if is_basic else QuestionPurpose.QUIZ
    question_ids = _judgeable_questions(db, session.lesson_id, purpose)
    if not question_ids:
        raise HTTPException(409, f"이 차시에는 {'기본 문제' if is_basic else '쪽지시험 문항'}가 없습니다.")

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
    may_repeat = _wrong_before(db, quiz) if quiz.round_no == REVISIT_ROUND else set()
    chosen = pick_questions(
        states, count=config.question_count, used_before=used_before, rng=rng, may_repeat=may_repeat
    )
    misconceptions = {q: _misconception(db, q) for q in chosen}
    missed = [] if is_basic else _skip_missed_rounds(db, quiz)
    forgotten = pick_forgotten(
        {q: states[q] for q in chosen},
        [q for q in chosen if misconceptions[q] is not None],
        target=forget_count(_forget_rate(db, quiz.round_no, missed), len(chosen), rng),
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
                revealed_at=None if is_basic else now_kst(),
            )
        )

    quiz.status = QuizStatus.IN_PROGRESS
    quiz.started_at = now_kst()
    db.commit()
    return _quiz_out(db, quiz)


@items.post("/{item_id}/mark", response_model=MarkResult)
def mark_item(item_id: int, body: MarkIn, db: Session = Depends(get_db)) -> MarkResult:
    """기본 문제에서 아이가 AI 학생의 답을 O/X로 채점합니다. 풀이 한 번에 한 번만 채점할 수 있습니다.

    쪽지시험은 채점된 채로 나가므로 이 API를 쓰지 않습니다.
    """
    item, quiz = _get_item(db, item_id)
    if not child_marks(quiz.round_no):
        raise HTTPException(409, "쪽지시험은 이미 채점되어 있어요. 아이가 채점하는 건 기본 문제뿐입니다.")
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
def use_hint(item_id: int, body: HintIn, db: Session = Depends(get_db)) -> HintOut:
    """다시 설명할 문항에서 힌트 보기. 1단계(판서 다시 보기)를 본 뒤에 2단계(개념 설명)가 열립니다.

    결과가 공개되고 맞음이 아닌 문항, 그리고 답하기 전의 되묻기 문항에서 볼 수 있습니다.
    이미 본 단계를 다시 부르면 같은 글을 돌려줍니다.
    """
    item, quiz = _get_item(db, item_id, followup_ok=True)
    question = db.get(Question, item.question_id)
    steps = _hint_steps(question)
    seen = {h.hint_no: h for h in _hints_seen(db, item.id)}
    if body.step in seen:
        return HintOut(step=body.step, text=seen[body.step].shown_text, hints_left=steps - len(seen))
    if quiz.status == QuizStatus.DONE:  # 되묻기 문항
        if _followup_answered(db, item):
            raise HTTPException(409, "이미 답한 질문이에요.")
    elif not _needs_re_explain(_revealed(db, item, quiz)):
        raise HTTPException(409, "힌트는 AI 학생이 맞히지 못한 문항을 다시 설명할 때 볼 수 있어요.")
    if body.step == CONCEPT_STEP:
        if 1 not in seen:
            raise HTTPException(409, "먼저 1단계 힌트(판서 다시 보기)를 봐 주세요.")
        if steps < CONCEPT_STEP:
            raise HTTPException(409, "이 문항은 개념 설명이 아직 준비되지 않았어요.")
        text = question.concept_explanation.strip()
    else:
        text = _hint_text(db, question, db.get(TeachingSession, quiz.session_id))
    db.add(HintUse(quiz_item_id=item.id, hint_no=body.step, shown_text=text))
    db.commit()
    return HintOut(step=body.step, text=text, hints_left=steps - len(seen) - 1)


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
    """다시 설명 → 다시 판정 → AI 학생이 다시 풂. 맞음이 아닐 때, 문항마다 2번까지 할 수 있습니다.

    기본 문제는 아이가 채점한 뒤에, 쪽지시험은 바로 할 수 있습니다.

    잊은 문항은 이 문항에 한 다시 설명만 보고 판정합니다 (PRD 4-2).
    """
    item, quiz = _get_item(db, item_id)
    answer = _latest(db, item.id)
    if child_marks(quiz.round_no) and answer.child_mark is None:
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
            revealed_at=None if child_marks(quiz.round_no) else now_kst(),
        )
    )
    db.commit()
    return _item_out(db, item, quiz)


@quizzes.post("/{quiz_id}/finish", response_model=QuizFinished)
def finish_quiz(quiz_id: int, db: Session = Depends(get_db)) -> QuizFinished:
    """시험 끝: 결과 요약과 다음 회차 예약. 처음부터 다 맞혔으면 AI 학생이 되물을 문항을 정합니다.

    기본 문제는 모든 문항의 마지막 풀이를 채점해야 끝낼 수 있습니다. 쪽지시험은 언제든 끝낼 수 있습니다.
    이미 끝났으면 같은 결과를 돌려줍니다.
    """
    quiz = _get_quiz(db, quiz_id, lock=True)
    if quiz.status == QuizStatus.SCHEDULED:
        raise HTTPException(409, "아직 시작하지 않은 쪽지시험입니다.")
    if quiz.status == QuizStatus.SKIPPED:
        raise HTTPException(409, "건너뛴 쪽지시험입니다.")

    quiz_items = _items(db, quiz.id)
    if quiz.status == QuizStatus.IN_PROGRESS:
        latest = {item.id: _latest(db, item.id) for item in quiz_items}
        unmarked = [str(item.position) for item in quiz_items if latest[item.id].child_mark is None]
        if unmarked and child_marks(quiz.round_no):
            raise HTTPException(409, f"아직 채점하지 않은 문항이 있어요: {', '.join(unmarked)}번")
        for item in quiz_items:
            item.final_state = latest[item.id].state
        all_correct = quiz_items and all(
            latest[i.id].attempt_no == 0 and latest[i.id].state == AnswerState.CORRECT for i in quiz_items
        )
        if all_correct and not child_marks(quiz.round_no):  # 되묻기는 쪽지시험에서만
            _pick_followup(db, quiz, quiz_items).is_followup = True
        quiz.status = QuizStatus.DONE
        quiz.finished_at = now_kst()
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
    resolved = all(r.final_state == AnswerState.CORRECT or r.re_explains >= MAX_RE_EXPLAIN for r in results)
    return QuizFinished(
        quiz_id=quiz.id,
        status=quiz.status,
        items=results,
        all_correct_first_try=bool(results) and all(r.first_state == AnswerState.CORRECT for r in results),
        passed=resolved and (followup is None or followup.answered),
        followup=followup,
        next_quiz=QuizScheduled.model_validate(next_quiz) if next_quiz else None,
    )


@quizzes.post("/{quiz_id}/followup", status_code=201, response_model=FollowupAnswered)
def answer_followup(quiz_id: int, body: ExplanationCreate, db: Session = Depends(get_db)) -> FollowupAnswered:
    """AI 학생이 되물은 질문("근데 3번은 왜 그런 거예요?")에 대한 아이의 답을 저장합니다.

    PRD 3-7: 설명이 맞는지 판정하지 않고, AI 학생의 지식도 바꾸지 않습니다. 기록으로만 남깁니다.
    """
    quiz = _get_quiz(db, quiz_id, lock=True)
    if quiz.status != QuizStatus.DONE:
        raise HTTPException(409, "쪽지시험을 끝낸 뒤에 답할 수 있어요.")
    item = db.scalar(select(QuizItem).where(QuizItem.quiz_id == quiz.id, QuizItem.is_followup.is_(True)))
    if item is None:
        raise HTTPException(409, "AI 학생이 되물은 질문이 없습니다.")
    if _followup_answered(db, item):
        raise HTTPException(409, "이미 답했습니다.")

    explanation = Explanation(
        session_id=quiz.session_id,
        quiz_item_id=item.id,
        purpose=ExplanationPurpose.FOLLOWUP,
        input_type=body.input_type,
        raw_text=body.raw_text,
        corrected_text=body.corrected_text,
        final_text=body.final_text.strip(),
    )
    db.add(explanation)
    db.commit()
    return FollowupAnswered(explanation_id=explanation.id)


# ── 놓친 쪽지시험 (PRD 3-7) ─────────────────────────────


@quizzes.post("/{quiz_id}/skip", response_model=QuizScheduled)
def skip_quiz(quiz_id: int, db: Session = Depends(get_db)) -> QuizScheduled:
    """놓친 시험 건너뛰기. 볼 날이 되었고 아직 시작하지 않은 시험만 건너뛸 수 있습니다.

    건너뛴 회차는 다시 묻지 않고(홈 목록에서 빠짐), 다음 회차의 망각률을 정할 때 반영됩니다.
    이미 건너뛰었으면 그대로 돌려줍니다.
    """
    quiz = _get_quiz(db, quiz_id, lock=True)
    if quiz.status == QuizStatus.SKIPPED:
        return QuizScheduled.model_validate(quiz)
    if quiz.status != QuizStatus.SCHEDULED:
        raise HTTPException(409, "이미 시작한 쪽지시험은 건너뛸 수 없어요.")
    if quiz.due_date > _today(db, quiz):
        raise HTTPException(409, "아직 볼 날이 되지 않은 쪽지시험이에요.")
    quiz.status = QuizStatus.SKIPPED
    db.commit()
    return QuizScheduled.model_validate(quiz)


@quizzes.post("/{quiz_id}/postpone", response_model=QuizScheduled)
def postpone_quiz(quiz_id: int, body: PostponeIn, db: Session = Depends(get_db)) -> QuizScheduled:
    """다음에 풀기: 볼 날을 뒤로 옮깁니다. 오늘보다 뒤이고, 다음 회차 날짜보다 앞이어야 합니다."""
    quiz = _get_quiz(db, quiz_id, lock=True)
    if quiz.status != QuizStatus.SCHEDULED:
        raise HTTPException(409, "시작하기 전인 쪽지시험만 날짜를 옮길 수 있어요.")
    if body.due_date <= _today(db, quiz):
        raise HTTPException(409, "오늘보다 뒤의 날짜로만 옮길 수 있어요.")
    next_quiz = db.scalar(select(Quiz).where(Quiz.session_id == quiz.session_id, Quiz.round_no == quiz.round_no + 1))
    if next_quiz is not None and body.due_date >= next_quiz.due_date:
        raise HTTPException(409, f"다음 회차({next_quiz.due_date}) 전 날짜로만 옮길 수 있어요.")
    quiz.due_date = body.due_date
    db.commit()
    return QuizScheduled.model_validate(quiz)
