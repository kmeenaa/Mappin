"""기본 문제·쪽지시험 API 테스트.

기본 문제(0회차): 시작 → 아이 채점 → 다시 설명 → 끝
쪽지시험(1회차~): 시작하면 채점돼 있음 → 다시 설명과 2단계 힌트 → 끝 → 되묻기, 그리고 망각과 LLM 실패
놓친 쪽지시험: 건너뛰기, 날짜 옮기기, 안 본 채 다음 회차를 시작하면 건너뜀

가르친 내용(아래 TEACH_*)으로 정해지는 상태:
  TQ1 (TR1 벼-메뚜기)          → 맞음    (판서 선 + 설명에 이유까지)
  TQ2 (TR2 메뚜기-개구리)      → 헷갈림  (판서 선만 있고 이유 없음)
  TQ3 (TR3 개구리-뱀)          → 모름    (가르치지 않음)
  TQ4 (TR1 + TR2)              → 헷갈림
  TB1 (기본 문제)는 쪽지시험에, TQ1~4는 기본 문제 시험에 나오지 않음. TN1 (필요한 관계 없음)은 어디에도 안 나옴
"""

import random
from datetime import date, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import func, select

from app.judging.cases import parse_lines
from app.judging.service import default_finder
from app.main import app
from app.models import (
    BoardSnapshot,
    Explanation,
    ForgetRule,
    Judgement,
    Keyword,
    LlmCall,
    Misconception,
    Question,
    QuestionRelation,
    Quiz,
    QuizAnswer,
    QuizRoundConfig,
    Relation,
    Student,
    TeachingSession,
)
from app.models.enums import (
    ExplanationPurpose,
    InputType,
    JudgementState,
    JudgementTrigger,
    LlmCallStatus,
    LlmRole,
    QuestionPurpose,
    QuestionType,
    QuizStatus,
)
from app.korean import fill
from app.quiz.llms import Llms, get_llms
from app.quiz.picking import forget_count, missed_key, pick_forgotten, pick_questions
from app.quiz.speaker import check_spoken, same_answer
from tests.judging_data import R, WORD_TERMS

TEACH_BOARD = "벼 -먹혀요-> 메뚜기, 메뚜기 -잡아먹혀요-> 개구리"
TEACH_SPEECH = "메뚜기는 스스로 양분을 못 만들어서 벼 잎을 먹어."

PROMPTS = {
    "TQ1": "벼는 메뚜기에게 먹힌다. (O/X)",
    "TQ2": "개구리가 먹는 것은?",
    "TQ3": "개구리를 잡아먹는 동물은?",
    "TQ4": "벼에서 개구리까지 양분이 가는 순서는?",
}


def _text(final_text: str) -> dict:
    return {"input_type": "text", "final_text": final_text}


@pytest.fixture
def quiz_setup(db, lesson):
    """TEST_C1 콘텐츠 + 위처럼 가르친 학생 + 수업 끝(1일차 시험 예약)까지. (학생, 시험) 반환."""
    for word, aliases in WORD_TERMS.items():
        db.add(Keyword(lesson_id=lesson.id, word=word, aliases=aliases, sound_alikes=[]))
    for rid in ("R1", "R2", "R3"):
        r = R[rid]
        db.add(Relation(id=f"T{rid}", lesson_id=lesson.id, word_a=r.word_a, word_b=r.word_b,
                        relation_text=r.relation, reason_text=r.reason))
    mc = {"1": "벼", "2": "메뚜기", "3": "뱀"}
    questions = [
        ("TQ1", QuestionType.OX, "O", None, "{단어} 카드 주변을 다시 볼래?", "뱀", ["TR1"], QuestionPurpose.QUIZ),
        ("TQ2", QuestionType.MULTIPLE_CHOICE, "2", mc, None, None, ["TR2"], QuestionPurpose.QUIZ),
        ("TQ3", QuestionType.SHORT_ANSWER, "뱀", None, "{단어}와 이어진 선을 다시 볼래?", "개구리", ["TR3"],
         QuestionPurpose.QUIZ),
        ("TQ4", QuestionType.MULTIPLE_CHOICE, "1", {"1": "벼→메뚜기→개구리", "2": "벼→개구리"}, None, None,
         ["TR1", "TR2"], QuestionPurpose.QUIZ),
        ("TB1", QuestionType.OX, "O", None, None, None, ["TR1"], QuestionPurpose.BASIC),
        ("TN1", QuestionType.OX, "O", None, None, None, [], QuestionPurpose.QUIZ),
    ]
    for qid, qtype, answer, choices, hint, hint_word, _, purpose in questions:
        db.add(Question(id=qid, lesson_id=lesson.id, prompt=PROMPTS.get(qid, f"{qid} 지문"), answer=answer,
                        answer_reason=f"{qid} 정답 이유", qtype=qtype, choices=choices, hint_template=hint,
                        hint_keyword=hint_word, purpose=purpose))
    db.flush()
    for qid, *_, rels, _ in questions:
        db.add_all([QuestionRelation(question_id=qid, relation_id=r) for r in rels])
    db.add(Misconception(id="TM1", question_id="TQ1", belief="식물도 흙에서 먹이를 먹는다", wrong_answer="X",
                         wrong_reason="벼는 흙에서 양분을 먹는 것 같아요."))

    for rule in db.scalars(select(ForgetRule)):  # 망각은 망각 테스트에서만 켭니다 (테스트가 끝나면 되돌아감)
        rule.rate = Decimal(0)

    student = Student(nickname="민지", grade=5, day_offset=0)
    db.add(student)
    db.flush()
    session = TeachingSession(student_id=student.id, lesson_id=lesson.id)
    db.add(session)
    db.flush()
    db.add(BoardSnapshot(session_id=session.id, version=1, data=parse_lines(TEACH_BOARD)))
    db.add(Explanation(session_id=session.id, purpose=ExplanationPurpose.LESSON, input_type=InputType.TEXT,
                       final_text=TEACH_SPEECH))
    db.flush()
    return student, session


@pytest.fixture
def quiz_id(client, quiz_setup):
    """수업을 끝내고 받은 1일차 쪽지시험(자동 채점) id"""
    student, session = quiz_setup
    res = client.post(f"/sessions/{session.id}/finish")
    assert res.status_code == 200, res.text
    return res.json()["quiz"]["id"]


@pytest.fixture
def basic_id(client, db, quiz_setup):
    """TQ1~TQ4를 기본 문제로 바꾸고 수업을 끝내서 받은 기본 문제(아이가 채점) id"""
    _, session = quiz_setup
    for qid in ("TQ1", "TQ2", "TQ3", "TQ4"):
        db.get(Question, qid).purpose = QuestionPurpose.BASIC
    db.get(Question, "TB1").purpose = QuestionPurpose.QUIZ
    db.get(QuizRoundConfig, 0).question_count = 5  # 테스트가 끝나면 되돌아감
    db.flush()
    res = client.post(f"/sessions/{session.id}/finish")
    assert res.status_code == 200, res.text
    return res.json()["basic_quiz"]["id"]


def _start(client, student_id: int, quiz_id: int, days: int = 1) -> dict:
    client.post(f"/dev/students/{student_id}/skip-days", json={"days": days})
    res = client.post(f"/quizzes/{quiz_id}/start")
    assert res.status_code == 200, res.text
    return res.json()


def _start_basic(client, basic_id: int) -> dict:
    res = client.post(f"/quizzes/{basic_id}/start")
    assert res.status_code == 200, res.text
    return res.json()


def _by_question(quiz: dict) -> dict[str, dict]:
    reverse = {prompt: qid for qid, prompt in PROMPTS.items()}
    return {reverse[item["prompt"]]: item for item in quiz["items"]}


def _only(db, *qids: str) -> None:
    """나머지 쪽지시험 문항을 기본 문제로 바꿔, 쪽지시험에 qids만 나오게 합니다."""
    for qid in ("TQ1", "TQ2", "TQ3", "TQ4"):
        if qid not in qids:
            db.get(Question, qid).purpose = QuestionPurpose.BASIC
    db.flush()


# ── 수업 끝: 기본 문제와 쪽지시험 ─────────────────────────


def test_finish_session_makes_basic_set_and_first_quiz(client, db, quiz_setup):
    student, session = quiz_setup
    body = client.post(f"/sessions/{session.id}/finish").json()
    basic, quiz = body["basic_quiz"], body["quiz"]
    assert basic["round_no"] == 0 and basic["kind"] == "basic" and basic["status"] == "scheduled"
    assert quiz["round_no"] == 1 and quiz["kind"] == "quiz"
    assert date.fromisoformat(quiz["due_date"]) == date.fromisoformat(basic["due_date"]) + timedelta(days=1)
    assert client.post(f"/sessions/{session.id}/finish").json() == body  # 다시 불러도 같음

    # 7일·30일 시험도 수업을 끝낼 때 함께 예약됨 (앞 회차를 건너뛰어도 남음)
    lesson_day = date.fromisoformat(basic["due_date"])
    later = db.scalars(select(Quiz).where(Quiz.session_id == session.id).order_by(Quiz.round_no)).all()
    assert [(q.round_no, (q.due_date - lesson_day).days) for q in later] == [(0, 0), (1, 1), (2, 7), (3, 30)]

    home = client.get(f"/students/{student.id}/home").json()
    assert [(q["quiz_id"], q["kind"]) for q in home["due_quizzes"]] == [(basic["id"], "basic")]  # 오늘은 기본 문제만


# ── 기본 문제: AI 학생이 풀고 아이가 채점 ─────────────────


def test_basic_start_hides_results_until_marked(client, db, quiz_setup, basic_id):
    quiz = _start_basic(client, basic_id)  # 수업 날 바로 풀 수 있음
    assert quiz["kind"] == "basic" and quiz["status"] == "in_progress"
    items = _by_question(quiz)
    assert set(items) == {"TQ1", "TQ2", "TQ3", "TQ4"}  # 쪽지 시험 문항(TB1)과 관계 없는 문항은 빠짐
    assert sorted(i["position"] for i in quiz["items"]) == [1, 2, 3, 4]
    for item in quiz["items"]:
        assert item["result"] is None and item["can_hint"] is False

    # 가짜 말하기: 맞음·헷갈림은 정답, 모름은 "모르겠어요"
    assert items["TQ1"]["ai_answer"] == "O" and TEACH_SPEECH.rstrip(".") in items["TQ1"]["ai_reason"]
    assert items["TQ2"]["ai_answer"] == "2" and "모르겠어요" in items["TQ2"]["ai_reason"]
    assert items["TQ3"]["ai_answer"] == "모르겠어요"

    states = {j.question_id: j.state for j in db.scalars(select(Judgement).where(Judgement.quiz_id == basic_id))}
    assert states == {"TQ1": JudgementState.CORRECT, "TQ2": JudgementState.CONFUSED,
                      "TQ3": JudgementState.UNKNOWN, "TQ4": JudgementState.CONFUSED}

    again = client.post(f"/quizzes/{basic_id}/start").json()
    assert [i["item_id"] for i in again["items"]] == [i["item_id"] for i in quiz["items"]]
    assert client.get(f"/quizzes/{basic_id}").json()["items"] == quiz["items"]
    assert client.post("/quizzes/999999999/start").status_code == 404


def test_basic_mark_reveals_state_and_evidence(client, basic_id):
    items = _by_question(_start_basic(client, basic_id))

    correct = client.post(f"/quiz-items/{items['TQ1']['item_id']}/mark", json={"mark": "O"}).json()
    assert correct["state"] == "correct" and correct["ai_correct"] and correct["mark_correct"]
    assert correct["mark"] == "O"
    assert correct["correct_answer"] == "O" and correct["answer_reason"] == "TQ1 정답 이유"
    assert correct["can_re_explain"] is False and correct["ai_line"] is None
    assert {"kind": "reason", "source": "speech", "text": TEACH_SPEECH.rstrip(".")} in correct["evidence"]
    assert client.post(f"/quiz-items/{items['TQ1']['item_id']}/mark", json={"mark": "X"}).status_code == 409

    unknown = client.post(f"/quiz-items/{items['TQ3']['item_id']}/mark", json={"mark": "O"}).json()
    assert unknown["state"] == "unknown" and not unknown["ai_correct"] and not unknown["mark_correct"]
    assert unknown["correct_answer"] is None and unknown["answer_reason"] is None  # 다시 설명이 끝날 때까지 숨김
    assert unknown["can_re_explain"] and unknown["re_explains_left"] == 2

    confused = client.post(f"/quiz-items/{items['TQ2']['item_id']}/mark", json={"mark": "O"}).json()
    assert confused["state"] == "confused" and confused["ai_correct"] and confused["mark_correct"]
    assert confused["correct_answer"] == "2" and confused["answer_reason"] is None  # 이유는 아직 숨김
    assert confused["evidence"] == [] and unknown["evidence"] == []  # 근거도 다시 설명이 끝날 때까지 숨김

    assert client.post(f"/quiz-items/{items['TQ4']['item_id']}/mark", json={"mark": "V"}).status_code == 422


def test_basic_re_explain_after_marking(client, db, basic_id):
    item_id = _by_question(_start_basic(client, basic_id))["TQ3"]["item_id"]
    redo = _text("뱀도 양분을 못 만들어서 개구리를 잡아먹어.")

    assert client.post(f"/quiz-items/{item_id}/re-explain", json=redo).status_code == 409  # 채점 먼저
    assert client.post(f"/quiz-items/{item_id}/hints", json={"step": 1}).status_code == 409  # 힌트도 채점 뒤
    client.post(f"/quiz-items/{item_id}/mark", json={"mark": "X"})
    assert client.post(f"/quiz-items/{item_id}/hints", json={"step": 1}).status_code == 200
    res = client.post(f"/quiz-items/{item_id}/re-explain", json=redo)
    assert res.status_code == 200, res.text
    item = res.json()
    assert item["attempt_no"] == 1 and item["ai_answer"] == "뱀" and item["result"] is None  # 새 풀이는 다시 채점

    result = client.post(f"/quiz-items/{item_id}/mark", json={"mark": "O"}).json()
    assert result["state"] == "correct" and result["correct_answer"] == "뱀"
    assert client.post(f"/quiz-items/{item_id}/re-explain", json=redo).status_code == 409  # 이미 맞힘

    saved = db.scalar(select(Explanation).where(Explanation.quiz_item_id == item_id))
    assert saved.purpose == ExplanationPurpose.RE_EXPLAIN and saved.final_text == redo["final_text"]
    triggers = db.scalars(select(Judgement.trigger).where(Judgement.question_id == "TQ3")).all()
    assert sorted(triggers) == sorted([JudgementTrigger.PRE_JUDGE, JudgementTrigger.RE_EXPLAIN])


def test_basic_re_explain_limit_then_answer_revealed(client, basic_id):
    item_id = _by_question(_start_basic(client, basic_id))["TQ2"]["item_id"]
    for attempt in (1, 2):
        client.post(f"/quiz-items/{item_id}/mark", json={"mark": "O"})
        res = client.post(f"/quiz-items/{item_id}/re-explain", json=_text("음 잘 모르겠어"))
        assert res.json()["attempt_no"] == attempt
    last = client.post(f"/quiz-items/{item_id}/mark", json={"mark": "O"}).json()
    assert last["state"] == "confused" and last["re_explains_left"] == 0 and not last["can_re_explain"]
    assert last["correct_answer"] == "2" and last["answer_reason"] == "TQ2 정답 이유"  # 2번 다 쓰면 공개
    assert {"kind": "relation", "source": "board", "text": "메뚜기 -잡아먹혀요-> 개구리"} in last["evidence"]
    res = client.post(f"/quiz-items/{item_id}/re-explain", json=_text("한 번 더"))
    assert res.status_code == 409 and "2번까지" in res.json()["detail"]


def test_basic_finish_needs_every_mark(client, quiz_id, basic_id):
    items = _by_question(_start_basic(client, basic_id))
    client.post(f"/quiz-items/{items['TQ1']['item_id']}/mark", json={"mark": "O"})
    early = client.post(f"/quizzes/{basic_id}/finish")
    assert early.status_code == 409 and "채점하지 않은" in early.json()["detail"]
    for qid in ("TQ2", "TQ3", "TQ4"):
        client.post(f"/quiz-items/{items[qid]['item_id']}/mark", json={"mark": "X"})

    body = client.post(f"/quizzes/{basic_id}/finish").json()
    assert body["status"] == "done" and body["passed"] is False  # 다시 설명하지 않은 문항이 있음
    assert body["followup"] is None  # 기본 문제는 되묻지 않음
    marks = {r["prompt"]: r["mark_correct"] for r in body["items"]}
    assert marks[PROMPTS["TQ1"]] is True and marks[PROMPTS["TQ2"]] is False  # TQ2는 AI가 맞혔는데 X
    assert body["next_quiz"]["id"] == quiz_id  # 다음은 이미 예약된 1일차 쪽지시험


# ── 쪽지시험: 채점된 채로 나감 ────────────────────────────


def test_quiz_arrives_graded(client, db, quiz_setup, quiz_id):
    student, _ = quiz_setup
    early = client.post(f"/quizzes/{quiz_id}/start")
    assert early.status_code == 409 and "부터 볼 수 있는" in early.json()["detail"]

    quiz = _start(client, student.id, quiz_id)
    assert quiz["kind"] == "quiz"
    items = _by_question(quiz)
    assert set(items) == {"TQ1", "TQ2", "TQ3", "TQ4"}  # 기본 문제(TB1)와 관계 없는 문항은 빠짐

    correct = items["TQ1"]["result"]
    assert correct["state"] == "correct" and correct["mark"] is None and correct["mark_correct"] is None
    assert correct["correct_answer"] == "O" and correct["answer_reason"] == "TQ1 정답 이유"
    assert correct["can_re_explain"] is False and items["TQ1"]["can_hint"] is False

    unknown = items["TQ3"]["result"]
    assert unknown["state"] == "unknown" and unknown["can_re_explain"] and items["TQ3"]["can_hint"]
    assert unknown["correct_answer"] is None and unknown["answer_reason"] is None  # 다시 설명이 끝날 때까지 숨김
    assert unknown["evidence"] == [] and correct["evidence"]  # 근거도 맞음일 때만 바로 보임

    confused = items["TQ2"]["result"]
    assert confused["state"] == "confused" and confused["correct_answer"] == "2" and confused["answer_reason"] is None

    res = client.post(f"/quiz-items/{items['TQ1']['item_id']}/mark", json={"mark": "O"})
    assert res.status_code == 409 and "기본 문제" in res.json()["detail"]
    assert client.get(f"/quizzes/{quiz_id}").json()["items"] == quiz["items"]


def test_quiz_re_explain_without_marking(client, quiz_setup, quiz_id):
    student, _ = quiz_setup
    item_id = _by_question(_start(client, student.id, quiz_id))["TQ3"]["item_id"]
    item = client.post(f"/quiz-items/{item_id}/re-explain",
                       json=_text("뱀도 양분을 못 만들어서 개구리를 잡아먹어.")).json()
    assert item["attempt_no"] == 1 and item["ai_answer"] == "뱀"
    assert item["result"]["state"] == "correct" and item["result"]["correct_answer"] == "뱀"  # 바로 다시 채점됨
    assert item["result"]["answer_reason"] == "TQ3 정답 이유" and item["can_hint"] is False


def test_quiz_finish_without_marks_and_schedules_next_round(client, db, quiz_setup, quiz_id):
    student, _ = quiz_setup
    items = _by_question(_start(client, student.id, quiz_id))
    done = client.post(f"/quizzes/{quiz_id}/finish")
    assert done.status_code == 200, done.text
    body = done.json()
    assert body["status"] == "done" and body["all_correct_first_try"] is False and body["followup"] is None
    assert body["passed"] is False
    finals = {r["prompt"]: r["final_state"] for r in body["items"]}
    assert finals[PROMPTS["TQ1"]] == "correct" and finals[PROMPTS["TQ3"]] == "unknown"
    assert all(r["correct_answer"] for r in body["items"]) and all(r["mark_correct"] is None for r in body["items"])

    round1 = db.get(Quiz, quiz_id)
    lesson_day = round1.due_date - timedelta(days=db.get(QuizRoundConfig, 1).day_after)
    assert body["next_quiz"]["round_no"] == 2 and body["next_quiz"]["kind"] == "quiz"
    assert date.fromisoformat(body["next_quiz"]["due_date"]) == lesson_day + timedelta(
        days=db.get(QuizRoundConfig, 2).day_after
    )

    assert client.post(f"/quizzes/{quiz_id}/finish").json() == body  # 다시 불러도 같음
    revealed = _by_question(client.get(f"/quizzes/{quiz_id}").json())["TQ3"]
    assert revealed["result"]["correct_answer"] == "뱀" and revealed["result"]["can_re_explain"] is False
    assert revealed["result"]["answer_reason"] == "TQ3 정답 이유" and "evidence" in revealed["result"]
    assert revealed["can_hint"] is False  # 끝난 시험은 힌트도 닫힘


def test_all_correct_first_try_gets_followup(client, db, quiz_setup, quiz_id):
    student, _ = quiz_setup
    _only(db, "TQ1")
    quiz = _start(client, student.id, quiz_id)
    assert len(quiz["items"]) == 1
    assert client.post(f"/quizzes/{quiz_id}/followup", json=_text("왜냐면")).status_code == 409  # 끝내기 전

    body = client.post(f"/quizzes/{quiz_id}/finish").json()
    assert body["all_correct_first_try"] is True
    assert body["followup"]["line"] == "저 다 맞았어요! 근데 1번은 왜 그런 거예요?"
    assert body["followup"]["answered"] is False and body["followup"]["can_hint"] is True
    assert body["passed"] is False  # 되묻기에 답해야 통과

    # 되묻기에 답하기 전에는 힌트를 볼 수 있음
    item_id = body["followup"]["item_id"]
    hint = client.post(f"/quiz-items/{item_id}/hints", json={"step": 1})
    assert hint.status_code == 200, hint.text
    assert hint.json()["text"] == "판서를 처음부터 천천히 다시 따라가 볼래?"  # 뱀 카드는 없음
    assert client.get(f"/quizzes/{quiz_id}").json()["followup"]["hints"][0]["step"] == 1

    judged_before = db.scalar(select(func.count()).select_from(Judgement))
    res = client.post(f"/quizzes/{quiz_id}/followup", json=_text("메뚜기는 양분을 못 만들어서 벼를 먹거든."))
    assert res.status_code == 201, res.text
    assert set(res.json()) == {"explanation_id"}  # 판정하지 않고 기록만
    assert db.scalar(select(func.count()).select_from(Judgement)) == judged_before
    assert client.post(f"/quizzes/{quiz_id}/followup", json=_text("또")).status_code == 409
    after = client.get(f"/quizzes/{quiz_id}").json()["followup"]
    assert after["answered"] is True and after["can_hint"] is False
    assert client.post(f"/quiz-items/{item_id}/hints", json={"step": 2}).status_code == 409  # 답한 뒤엔 닫힘
    assert client.post(f"/quizzes/{quiz_id}/finish").json()["passed"] is True


# ── 힌트: 1단계 판서 다시 보기 → 2단계 개념 설명 ──────────


def test_hints_open_in_two_steps(client, db, quiz_setup, quiz_id):
    student, _ = quiz_setup
    db.get(Question, "TQ3").concept_explanation = "뱀은 개구리를 잡아먹어요. 뱀도 양분을 못 만들거든요."
    db.get(Question, "TQ4").hint_template = "{단어} 카드 주변을 다시 볼래?"
    db.get(Question, "TQ4").hint_keyword = "뱀"
    db.flush()
    items = _by_question(_start(client, student.id, quiz_id))
    assert items["TQ3"]["hint_steps"] == 2 and items["TQ2"]["hint_steps"] == 1
    tq3 = items["TQ3"]["item_id"]

    early = client.post(f"/quiz-items/{tq3}/hints", json={"step": 2})
    assert early.status_code == 409 and "1단계" in early.json()["detail"]
    first = client.post(f"/quiz-items/{tq3}/hints", json={"step": 1}).json()
    assert first == {"step": 1, "text": "개구리와 이어진 선을 다시 볼래?", "hints_left": 1}
    assert client.post(f"/quiz-items/{tq3}/hints", json={"step": 1}).json() == first  # 다시 불러도 같음
    second = client.post(f"/quiz-items/{tq3}/hints", json={"step": 2}).json()
    assert second == {"step": 2, "text": "뱀은 개구리를 잡아먹어요. 뱀도 양분을 못 만들거든요.", "hints_left": 0}

    shown = _by_question(client.get(f"/quizzes/{quiz_id}").json())["TQ3"]
    assert [h["step"] for h in shown["hints"]] == [1, 2] and shown["can_hint"] is False

    # 맞힌 문항은 힌트가 없음
    res = client.post(f"/quiz-items/{items['TQ1']['item_id']}/hints", json={"step": 1})
    assert res.status_code == 409 and "다시 설명할 때" in res.json()["detail"]
    # 아이가 그 카드를 만들지 않았으면 단어를 넣지 않고, 힌트 문장이 없어도 같은 문장
    assert client.post(f"/quiz-items/{items['TQ4']['item_id']}/hints",
                       json={"step": 1}).json()["text"] == "판서를 처음부터 천천히 다시 따라가 볼래?"
    tq2 = items["TQ2"]["item_id"]
    assert client.post(f"/quiz-items/{tq2}/hints", json={"step": 1}).json()["hints_left"] == 0
    res = client.post(f"/quiz-items/{tq2}/hints", json={"step": 2})
    assert res.status_code == 409 and "준비되지" in res.json()["detail"]  # 개념 설명이 없는 문항
    assert client.post(f"/quiz-items/{tq2}/hints", json={"step": 3}).status_code == 422


# ── 망각 ──────────────────────────────────────────────


def test_forgotten_item_uses_misconception_and_only_new_explanation(client, db, quiz_setup, quiz_id):
    student, _ = quiz_setup
    _only(db, "TQ1")
    db.get(ForgetRule, (1, "")).rate = Decimal("1")  # 테스트가 끝나면 되돌아감
    db.flush()

    item = _start(client, student.id, quiz_id)["items"][0]
    assert item["ai_answer"] == "X" and item["ai_reason"] == "벼는 흙에서 양분을 먹는 것 같아요."
    result = item["result"]
    assert result["state"] == "forgotten" and result["ai_line"] == "배웠는데 잊어버렸어요."
    assert result["can_re_explain"] and item["can_hint"]

    # 수업 때 설명으로는 맞음이지만, 잊은 문항은 다시 설명만 보므로 모름이 됩니다
    again = client.post(f"/quiz-items/{item['item_id']}/re-explain", json=_text("음 잘 모르겠어")).json()
    assert again["ai_answer"] == "모르겠어요"


def test_forget_rate_rises_when_earlier_round_skipped(client, db, quiz_setup, quiz_id):
    """1회차를 안 본 채 7일째 시험을 시작하면 1회차는 건너뜀이 되고, '1회차 건너뜀' 망각률을 씁니다."""
    student, session = quiz_setup
    _only(db, "TQ1")
    db.get(ForgetRule, (2, "1")).rate = Decimal("1")  # 다른 규칙은 0 (테스트가 끝나면 되돌아감)
    db.flush()
    round2 = db.scalar(select(Quiz).where(Quiz.session_id == session.id, Quiz.round_no == 2))

    item = _start(client, student.id, round2.id, days=7)["items"][0]
    assert item["result"]["state"] == "forgotten"
    assert db.get(Quiz, quiz_id).status == QuizStatus.SKIPPED
    assert client.post(f"/quizzes/{quiz_id}/start").status_code == 409  # 건너뛴 시험은 다시 못 봄


def test_started_earlier_round_counts_as_taken(client, db, quiz_setup, quiz_id):
    student, session = quiz_setup
    _only(db, "TQ1")
    db.get(ForgetRule, (2, "1")).rate = Decimal("1")
    db.flush()
    _start(client, student.id, quiz_id)  # 1회차를 시작만 하고 끝내지 않음
    round2 = db.scalar(select(Quiz).where(Quiz.session_id == session.id, Quiz.round_no == 2))

    item = _start(client, student.id, round2.id, days=6)["items"][0]
    assert item["result"]["state"] == "correct"  # 1회차는 본 것으로 쳐서 (2, "") 규칙 = 0%
    assert db.get(Quiz, quiz_id).status == QuizStatus.IN_PROGRESS


def test_skip_missed_quiz(client, db, quiz_setup, quiz_id):
    student, _ = quiz_setup
    early = client.post(f"/quizzes/{quiz_id}/skip")
    assert early.status_code == 409 and "볼 날" in early.json()["detail"]

    client.post(f"/dev/students/{student.id}/skip-days", json={"days": 2})  # 하루 놓침
    home = client.get(f"/students/{student.id}/home").json()
    assert [(q["quiz_id"], q["is_overdue"]) for q in home["due_quizzes"] if q["kind"] == "quiz"] == [(quiz_id, True)]

    res = client.post(f"/quizzes/{quiz_id}/skip")
    assert res.status_code == 200, res.text
    assert res.json()["status"] == "skipped"
    assert client.post(f"/quizzes/{quiz_id}/skip").json() == res.json()  # 다시 불러도 같음
    home = client.get(f"/students/{student.id}/home").json()
    assert quiz_id not in [q["quiz_id"] for q in home["due_quizzes"]]  # 건너뛴 시험은 홈에서 빠짐
    assert client.post(f"/quizzes/{quiz_id}/start").status_code == 409
    assert client.post(f"/quizzes/{quiz_id}/finish").status_code == 409


def test_postpone_missed_quiz(client, db, quiz_setup, quiz_id):
    student, session = quiz_setup
    client.post(f"/dev/students/{student.id}/skip-days", json={"days": 2})
    today = db.get(Quiz, quiz_id).due_date + timedelta(days=1)
    round2 = db.scalar(select(Quiz).where(Quiz.session_id == session.id, Quiz.round_no == 2))

    res = client.post(f"/quizzes/{quiz_id}/postpone", json={"due_date": str(today)})
    assert res.status_code == 409 and "오늘보다 뒤" in res.json()["detail"]
    res = client.post(f"/quizzes/{quiz_id}/postpone", json={"due_date": str(round2.due_date)})
    assert res.status_code == 409 and "다음 회차" in res.json()["detail"]

    new_day = today + timedelta(days=2)
    res = client.post(f"/quizzes/{quiz_id}/postpone", json={"due_date": str(new_day)})
    assert res.status_code == 200, res.text
    assert res.json()["due_date"] == str(new_day) and res.json()["status"] == "scheduled"
    home = client.get(f"/students/{student.id}/home").json()
    assert quiz_id not in [q["quiz_id"] for q in home["due_quizzes"]]  # 오늘 볼 목록에서 빠짐

    _start(client, student.id, quiz_id, days=2)
    assert client.post(f"/quizzes/{quiz_id}/postpone", json={"due_date": str(new_day)}).status_code == 409
    assert client.post(f"/quizzes/{quiz_id}/skip").status_code == 409  # 시작한 시험은 건너뛸 수 없음


def test_followup_prefers_what_was_wrong_before(client, db, quiz_setup, quiz_id):
    """1회차에 TQ3을 틀렸다가 다시 설명해서 고친 뒤, 7일째에 다 맞히면 TQ3을 되묻습니다."""
    student, session = quiz_setup
    _only(db, "TQ1", "TQ3")
    items = _by_question(_start(client, student.id, quiz_id))
    assert items["TQ3"]["result"]["state"] == "unknown"
    client.post(f"/quiz-items/{items['TQ3']['item_id']}/re-explain",
                json=_text("뱀도 양분을 못 만들어서 개구리를 잡아먹어."))
    client.post(f"/quizzes/{quiz_id}/finish")

    round2 = db.scalar(select(Quiz).where(Quiz.session_id == session.id, Quiz.round_no == 2))
    quiz = _start(client, student.id, round2.id, days=6)
    tq3 = _by_question(quiz)["TQ3"]
    assert tq3["result"]["state"] == "correct"
    body = client.post(f"/quizzes/{round2.id}/finish").json()
    assert body["all_correct_first_try"] is True and body["followup"]["position"] == tq3["position"]


# ── LLM 실패와 말하는 LLM 검사 ─────────────────────────


def test_finder_failure_keeps_quiz_scheduled(client, db, quiz_setup, quiz_id):
    student, _ = quiz_setup

    async def broken(request):
        raise RuntimeError("모델 서버 오류")

    app.dependency_overrides[get_llms] = lambda: Llms(finder_for=lambda db, lesson_id: broken, speaker=None)
    client.post(f"/dev/students/{student.id}/skip-days", json={"days": 1})
    res = client.post(f"/quizzes/{quiz_id}/start")
    assert res.status_code == 503
    assert db.get(Quiz, quiz_id).status == QuizStatus.SCHEDULED
    calls = db.scalars(select(LlmCall).where(LlmCall.status == LlmCallStatus.ERROR,
                                             LlmCall.request["question"]["id"].astext.like("TQ%"))).all()
    assert len(calls) == 4


def test_speaker_answer_is_checked_against_state(client, db, quiz_setup, quiz_id):
    student, _ = quiz_setup

    async def always_x(request):
        return {"answer": "X", "reason": "그냥요.", "model": "fake-speaker", "prompt_version": "t1"}

    app.dependency_overrides[get_llms] = lambda: Llms(finder_for=default_finder, speaker=always_x)
    items = _by_question(_start(client, student.id, quiz_id))
    # TQ1은 맞음인데 X(오답)라고 해서 고정 문장으로 대신, TQ3은 모름이라 오답 X를 그대로 씀
    assert items["TQ1"]["ai_answer"] == "O"
    assert items["TQ3"]["ai_answer"] == "X" and items["TQ3"]["ai_reason"] == "그냥요."

    answers = {a.quiz_item_id: a for a in db.scalars(select(QuizAnswer).where(
        QuizAnswer.quiz_item_id.in_([i["item_id"] for i in items.values()])))}
    assert answers[items["TQ1"]["item_id"]].used_fallback is True
    assert answers[items["TQ3"]["item_id"]].used_fallback is False
    call = db.get(LlmCall, answers[items["TQ3"]["item_id"]].speaker_call_id)
    assert call.role == LlmRole.SPEAKER and call.model == "fake-speaker"
    # 말하는 LLM에는 정답과 정답 이유를 넘기지 않습니다
    assert set(call.request["question"]) == {"prompt", "qtype", "choices"} and call.request["state"] == "unknown"
    assert "뱀" not in str(call.request) and "정답 이유" not in str(call.request)


# ── DB 없이: 고르기, 조사, 답 비교 ─────────────────────


def test_pick_questions_includes_taught_and_avoids_repeats():
    states = {f"Q{i}": JudgementState.UNKNOWN for i in range(1, 8)} | {"Q9": JudgementState.CONFUSED}
    for seed in range(20):
        chosen = pick_questions(states, count=5, used_before={"Q1", "Q2"}, rng=random.Random(seed))
        assert len(chosen) == 5 and "Q9" in chosen and not {"Q1", "Q2"} & set(chosen)
    assert len(pick_questions(states, count=10, used_before=set(), rng=random.Random(0))) == 8


def test_pick_questions_may_repeat_wrong_before():
    states = {f"Q{i}": JudgementState.CORRECT for i in range(1, 8)}
    for seed in range(20):
        chosen = pick_questions(states, count=3, used_before={"Q1", "Q2", "Q3", "Q4"}, rng=random.Random(seed),
                                may_repeat={"Q1"})
        assert set(chosen) <= {"Q1", "Q5", "Q6", "Q7"}  # 전에 틀린 Q1은 새 문항처럼, Q2~Q4는 빠짐


def test_forgetting_counts():
    # 나누어떨어지면 그대로
    assert [forget_count(r, 5, random.Random(0)) for r in (0, Decimal("0.4"), 1)] == [0, 2, 5]
    # 30% × 5문항 = 1.5개 → 1개와 2개가 절반쯤씩
    counts = [forget_count(Decimal("0.3"), 5, random.Random(seed)) for seed in range(400)]
    assert set(counts) == {1, 2} and 150 < counts.count(2) < 250
    assert {forget_count(Decimal("0.1"), 5, random.Random(seed)) for seed in range(50)} == {0, 1}

    C, U, W, F = JudgementState.CORRECT, JudgementState.UNKNOWN, JudgementState.WRONG, JudgementState.CONFUSED
    rng = random.Random(0)
    # 이미 틀리는 문항(모름·틀림)이 목표를 채우면 일부러 틀리지 않음. 헷갈림은 답을 맞히므로 세지 않음
    assert pick_forgotten({"Q1": C, "Q2": U, "Q3": W, "Q4": F}, {"Q1"}, target=2, rng=rng) == set()
    assert pick_forgotten({"Q1": C, "Q2": U, "Q4": F}, {"Q1", "Q4"}, target=2, rng=rng) == {"Q1"}
    # 오개념이 있는 맞음 문항만, 있는 만큼만
    assert pick_forgotten({"Q1": C, "Q2": C}, {"Q1"}, target=5, rng=rng) == {"Q1"}
    assert missed_key([2, 1]) == "1,2" and missed_key([]) == ""


def test_fill_josa():
    assert fill("{단어}와 이어진 선", 단어="뱀") == "뱀과 이어진 선"
    assert fill("“{카드1}”과 “{카드2}”를", 카드1="벼", 카드2="개구리") == "“벼”와 “개구리”를"
    assert fill("{단어}에서 시작하는 {단어}로", 단어="벼") == "벼에서 시작하는 벼로"
    assert fill("{번호}번은", 번호="3") == "3번은"


def test_same_answer_and_spoken_check():
    assert same_answer("1.0", "1") and same_answer(" o ", "O") and not same_answer("ㄱ", "ㄴ")
    q = Question(id="X", lesson_id="X", prompt="p", answer="2", answer_reason="r",
                 qtype=QuestionType.MULTIPLE_CHOICE, choices={"1": "a", "2": "b"})
    from app.models.enums import AnswerState
    assert check_spoken({"answer": "2", "reason": "왜냐면"}, q, AnswerState.CORRECT) == ("2", "왜냐면")
    assert check_spoken({"answer": "1", "reason": "왜냐면"}, q, AnswerState.CORRECT) is None
    assert check_spoken({"answer": "2", "reason": "왜냐면"}, q, AnswerState.WRONG) is None
    assert check_spoken({"answer": "5", "reason": "왜냐면"}, q, AnswerState.WRONG) is None
    assert check_spoken({"answer": "2"}, q, AnswerState.CORRECT) is None
