"""쪽지시험 API 테스트: 시작 → 채점 → 힌트 → 다시 설명 → 끝 → 되묻기, 그리고 망각과 LLM 실패.

가르친 내용(아래 TEACH_*)으로 정해지는 상태:
  TQ1 (TR1 벼-메뚜기)          → 맞음    (판서 선 + 설명에 이유까지)
  TQ2 (TR2 메뚜기-개구리)      → 헷갈림  (판서 선만 있고 이유 없음)
  TQ3 (TR3 개구리-뱀)          → 모름    (가르치지 않음)
  TQ4 (TR1 + TR2)              → 헷갈림
  TB1 (기본 문제), TN1 (필요한 관계 없음) → 쪽지시험에 나오지 않음
"""

import random
from datetime import date, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import select

from app.judging.cases import parse_lines
from app.judging.service import default_finder
from app.main import app
from app.models import (
    BoardSnapshot,
    Explanation,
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
from app.quiz.picking import forget_count, pick_forgotten, pick_questions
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
    student, session = quiz_setup
    res = client.post(f"/sessions/{session.id}/finish")
    assert res.status_code == 200, res.text
    return res.json()["quiz"]["id"]


def _start(client, student_id: int, quiz_id: int) -> dict:
    client.post(f"/dev/students/{student_id}/skip-days", json={"days": 1})
    res = client.post(f"/quizzes/{quiz_id}/start")
    assert res.status_code == 200, res.text
    return res.json()


def _by_question(quiz: dict) -> dict[str, dict]:
    reverse = {prompt: qid for qid, prompt in PROMPTS.items()}
    return {reverse[item["prompt"]]: item for item in quiz["items"]}


def _only(db, *qids: str) -> None:
    """나머지 쪽지시험 문항을 기본 문제로 바꿔, 시험에 qids만 나오게 합니다."""
    for qid in ("TQ1", "TQ2", "TQ3", "TQ4"):
        if qid not in qids:
            db.get(Question, qid).purpose = QuestionPurpose.BASIC
    db.flush()


# ── 시작 ──────────────────────────────────────────────


def test_start_judges_everything_and_hides_answers(client, db, quiz_setup, quiz_id):
    student, _ = quiz_setup
    early = client.post(f"/quizzes/{quiz_id}/start")
    assert early.status_code == 409 and "부터 볼 수 있는" in early.json()["detail"]

    quiz = _start(client, student.id, quiz_id)
    assert quiz["status"] == "in_progress" and quiz["hints_left"] == 3
    items = _by_question(quiz)
    assert set(items) == {"TQ1", "TQ2", "TQ3", "TQ4"}  # 기본 문제와 관계 없는 문항은 빠짐
    assert sorted(i["position"] for i in quiz["items"]) == [1, 2, 3, 4]
    for item in quiz["items"]:
        assert item["result"] is None and "state" not in item and "correct_answer" not in item

    # 가짜 말하기: 맞음·헷갈림은 정답, 모름은 "모르겠어요"
    assert items["TQ1"]["ai_answer"] == "O" and TEACH_SPEECH.rstrip(".") in items["TQ1"]["ai_reason"]
    assert items["TQ2"]["ai_answer"] == "2" and "모르겠어요" in items["TQ2"]["ai_reason"]
    assert items["TQ3"]["ai_answer"] == "모르겠어요"

    states = {j.question_id: j.state for j in db.scalars(select(Judgement).where(Judgement.quiz_id == quiz_id))}
    assert states == {"TQ1": JudgementState.CORRECT, "TQ2": JudgementState.CONFUSED,
                      "TQ3": JudgementState.UNKNOWN, "TQ4": JudgementState.CONFUSED}

    again = client.post(f"/quizzes/{quiz_id}/start").json()
    assert [i["item_id"] for i in again["items"]] == [i["item_id"] for i in quiz["items"]]
    assert client.get(f"/quizzes/{quiz_id}").json()["items"] == quiz["items"]
    assert client.post("/quizzes/999999999/start").status_code == 404


# ── 채점 ──────────────────────────────────────────────


def test_mark_reveals_state_and_evidence(client, quiz_setup, quiz_id):
    student, _ = quiz_setup
    items = _by_question(_start(client, student.id, quiz_id))

    correct = client.post(f"/quiz-items/{items['TQ1']['item_id']}/mark", json={"mark": "O"}).json()
    assert correct["state"] == "correct" and correct["ai_correct"] and correct["mark_correct"]
    assert correct["correct_answer"] == "O" and correct["answer_reason"] == "TQ1 정답 이유"
    assert correct["can_re_explain"] is False and correct["ai_line"] is None
    assert {"kind": "reason", "source": "speech", "text": TEACH_SPEECH.rstrip(".")} in correct["evidence"]
    assert client.post(f"/quiz-items/{items['TQ1']['item_id']}/mark", json={"mark": "X"}).status_code == 409

    unknown = client.post(f"/quiz-items/{items['TQ3']['item_id']}/mark", json={"mark": "O"}).json()
    assert unknown["state"] == "unknown" and not unknown["ai_correct"] and not unknown["mark_correct"]
    assert unknown["correct_answer"] is None and unknown["answer_reason"] is None  # 아직 정답을 숨김
    assert unknown["can_re_explain"] and unknown["re_explains_left"] == 2

    confused = client.post(f"/quiz-items/{items['TQ2']['item_id']}/mark", json={"mark": "O"}).json()
    assert confused["state"] == "confused" and confused["ai_correct"] and confused["mark_correct"]
    assert confused["correct_answer"] == "2" and confused["answer_reason"] is None  # 이유는 아직 숨김
    assert {"kind": "relation", "source": "board", "text": "메뚜기 -잡아먹혀요-> 개구리"} in confused["evidence"]

    assert client.post(f"/quiz-items/{items['TQ4']['item_id']}/mark", json={"mark": "V"}).status_code == 422


# ── 다시 설명 ─────────────────────────────────────────


def test_re_explain_fixes_an_unknown_item(client, db, quiz_setup, quiz_id):
    student, _ = quiz_setup
    item_id = _by_question(_start(client, student.id, quiz_id))["TQ3"]["item_id"]
    redo = _text("뱀도 양분을 못 만들어서 개구리를 잡아먹어.")

    assert client.post(f"/quiz-items/{item_id}/re-explain", json=redo).status_code == 409  # 채점 먼저
    client.post(f"/quiz-items/{item_id}/mark", json={"mark": "X"})
    res = client.post(f"/quiz-items/{item_id}/re-explain", json=redo)
    assert res.status_code == 200, res.text
    item = res.json()
    assert item["attempt_no"] == 1 and item["ai_answer"] == "뱀" and item["result"] is None

    result = client.post(f"/quiz-items/{item_id}/mark", json={"mark": "O"}).json()
    assert result["state"] == "correct" and result["correct_answer"] == "뱀"
    assert client.post(f"/quiz-items/{item_id}/re-explain", json=redo).status_code == 409  # 이미 맞힘

    saved = db.scalar(select(Explanation).where(Explanation.quiz_item_id == item_id))
    assert saved.purpose == ExplanationPurpose.RE_EXPLAIN and saved.final_text == redo["final_text"]
    triggers = db.scalars(select(Judgement.trigger).where(Judgement.question_id == "TQ3")).all()
    assert sorted(triggers) == sorted([JudgementTrigger.PRE_JUDGE, JudgementTrigger.RE_EXPLAIN])


def test_re_explain_limit_then_answer_revealed(client, quiz_setup, quiz_id):
    student, _ = quiz_setup
    item_id = _by_question(_start(client, student.id, quiz_id))["TQ2"]["item_id"]
    for attempt in (1, 2):
        client.post(f"/quiz-items/{item_id}/mark", json={"mark": "O"})
        res = client.post(f"/quiz-items/{item_id}/re-explain", json=_text("음 잘 모르겠어"))
        assert res.json()["attempt_no"] == attempt
    last = client.post(f"/quiz-items/{item_id}/mark", json={"mark": "O"}).json()
    assert last["state"] == "confused" and last["re_explains_left"] == 0 and not last["can_re_explain"]
    assert last["correct_answer"] == "2" and last["answer_reason"] == "TQ2 정답 이유"  # 2번 다 쓰면 공개
    res = client.post(f"/quiz-items/{item_id}/re-explain", json=_text("한 번 더"))
    assert res.status_code == 409 and "2번까지" in res.json()["detail"]


# ── 힌트 ──────────────────────────────────────────────


def test_hints(client, quiz_setup, quiz_id):
    student, _ = quiz_setup
    items = _by_question(_start(client, student.id, quiz_id))

    first = client.post(f"/quiz-items/{items['TQ3']['item_id']}/hints").json()
    assert first == {"hint_no": 1, "text": "개구리와 이어진 선을 다시 볼래?", "hints_left": 2}
    again = client.post(f"/quiz-items/{items['TQ3']['item_id']}/hints").json()
    assert again == first  # 같은 문항은 횟수가 줄지 않음

    no_card = client.post(f"/quiz-items/{items['TQ1']['item_id']}/hints").json()
    assert no_card["text"] == "판서를 처음부터 천천히 다시 따라가 볼래?"  # 뱀 카드가 없으니 단어를 넣지 않음
    client.post(f"/quiz-items/{items['TQ2']['item_id']}/hints")
    over = client.post(f"/quiz-items/{items['TQ4']['item_id']}/hints")
    assert over.status_code == 409 and "3번까지" in over.json()["detail"]
    assert client.get(f"/quizzes/{quiz_id}").json()["hints_left"] == 0


# ── 끝과 되묻기 ───────────────────────────────────────


def test_finish_summarises_and_schedules_next_round(client, db, quiz_setup, quiz_id):
    student, _ = quiz_setup
    quiz = _start(client, student.id, quiz_id)
    items = _by_question(quiz)
    client.post(f"/quiz-items/{items['TQ1']['item_id']}/mark", json={"mark": "O"})

    early = client.post(f"/quizzes/{quiz_id}/finish")
    assert early.status_code == 409 and "채점하지 않은" in early.json()["detail"]
    for qid in ("TQ2", "TQ3", "TQ4"):
        client.post(f"/quiz-items/{items[qid]['item_id']}/mark", json={"mark": "X"})

    done = client.post(f"/quizzes/{quiz_id}/finish")
    assert done.status_code == 200, done.text
    body = done.json()
    assert body["status"] == "done" and body["all_correct_first_try"] is False and body["followup"] is None
    finals = {r["prompt"]: r["final_state"] for r in body["items"]}
    assert finals[PROMPTS["TQ1"]] == "correct" and finals[PROMPTS["TQ3"]] == "unknown"
    assert all(r["correct_answer"] for r in body["items"])

    round1 = db.get(Quiz, quiz_id)
    lesson_day = round1.due_date - timedelta(days=db.get(QuizRoundConfig, 1).day_after)
    assert body["next_quiz"]["round_no"] == 2
    assert date.fromisoformat(body["next_quiz"]["due_date"]) == lesson_day + timedelta(
        days=db.get(QuizRoundConfig, 2).day_after
    )

    assert client.post(f"/quizzes/{quiz_id}/finish").json() == body  # 다시 불러도 같음
    assert client.post(f"/quiz-items/{items['TQ2']['item_id']}/mark", json={"mark": "O"}).status_code == 409
    revealed = _by_question(client.get(f"/quizzes/{quiz_id}").json())["TQ3"]["result"]
    assert revealed["correct_answer"] == "뱀" and revealed["can_re_explain"] is False


def test_all_correct_first_try_gets_followup(client, db, quiz_setup, quiz_id):
    student, _ = quiz_setup
    _only(db, "TQ1")
    quiz = _start(client, student.id, quiz_id)
    assert len(quiz["items"]) == 1
    client.post(f"/quiz-items/{quiz['items'][0]['item_id']}/mark", json={"mark": "O"})
    assert client.post(f"/quizzes/{quiz_id}/followup", json=_text("왜냐면")).status_code == 409  # 끝내기 전

    body = client.post(f"/quizzes/{quiz_id}/finish").json()
    assert body["all_correct_first_try"] is True
    assert body["followup"]["line"] == "저 다 맞았어요! 근데 1번은 왜 그런 거예요?"
    assert body["followup"]["answered"] is False

    res = client.post(f"/quizzes/{quiz_id}/followup", json=_text("메뚜기는 양분을 못 만들어서 벼를 먹거든."))
    assert res.status_code == 201, res.text
    assert res.json()["state"] == "correct"
    assert client.post(f"/quizzes/{quiz_id}/followup", json=_text("또")).status_code == 409
    assert client.get(f"/quizzes/{quiz_id}").json()["followup"]["answered"] is True


# ── 망각 ──────────────────────────────────────────────


def test_forgotten_item_uses_misconception_and_only_new_explanation(client, db, quiz_setup, quiz_id):
    student, _ = quiz_setup
    _only(db, "TQ1")
    db.get(QuizRoundConfig, 1).forget_rate = Decimal("1")  # 테스트가 끝나면 되돌아감
    db.flush()

    item = _start(client, student.id, quiz_id)["items"][0]
    assert item["ai_answer"] == "X" and item["ai_reason"] == "벼는 흙에서 양분을 먹는 것 같아요."
    result = client.post(f"/quiz-items/{item['item_id']}/mark", json={"mark": "X"}).json()
    assert result["state"] == "forgotten" and result["mark_correct"] is True
    assert result["ai_line"] == "배웠는데 잊어버렸어요." and result["can_re_explain"]

    # 수업 때 설명으로는 맞음이지만, 잊은 문항은 다시 설명만 보므로 모름이 됩니다
    again = client.post(f"/quiz-items/{item['item_id']}/re-explain", json=_text("음 잘 모르겠어")).json()
    assert again["ai_answer"] == "모르겠어요"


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


def test_forgetting_counts():
    assert [forget_count(r, 5) for r in (0, Decimal("0.3"), Decimal("0.5"), 1)] == [0, 2, 3, 5]
    assert pick_forgotten(["Q1", "Q2"], count=5, rng=random.Random(0)) == {"Q1", "Q2"}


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
