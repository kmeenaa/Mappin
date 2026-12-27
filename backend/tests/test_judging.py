"""판정 테스트: 시트 7 검증 사례, 인용 검사, 상태 규칙, 판서 문장, 찾는 LLM 호출, DB 저장."""

import asyncio
from dataclasses import replace
from datetime import date, datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from app.judging.cases import KOREAN, STATE_NAMES, parse_lines, run_cases
from app.judging.finder import call_finder
from app.judging.quotes import locate
from app.judging.rules import RelationInfo, RelationStatus, evaluate, question_state, relation_status
from app.judging.service import FinderUnavailable, judge_question
from app.judging.statements import Statement, board_statements, board_texts, in_order
from app.models import (
    BoardSnapshot,
    Explanation,
    Judgement,
    Keyword,
    LlmCall,
    Question,
    QuestionRelation,
    Quiz,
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
    QuestionType,
)
from tests.judging_data import C1, R, SHEET7_CASES

T0 = datetime(2026, 12, 22, 10, 0, tzinfo=timezone.utc)
TERMS = C1.keyword_terms


def _stmts(*texts: str) -> list[Statement]:
    return [Statement(f"e{i}", "speech", t) for i, t in enumerate(texts, start=1)]


def _q(sid: str, text: str) -> dict:
    return {"statement_id": sid, "text": text}


# ── 시트 7 검증 사례 ─────────────────────────────────────

SHEET7_RESULTS = {r.case.id: r for r in asyncio.run(run_cases(SHEET7_CASES, C1))}


@pytest.mark.parametrize("case_id", [c.id for c in SHEET7_CASES])
def test_sheet7_case(case_id):
    result = SHEET7_RESULTS[case_id]
    assert not result.skipped, result.note
    assert result.got == result.expected, (
        f"{case_id}: 기대 {KOREAN[result.expected]}, 결과 {KOREAN[result.got]} "
        f"{[(r.relation_id, r.status.value) for r in result.evaluation.relations]}"
    )


def test_sheet7_evidence_matches_sheet():
    """V1: 근거로 인용한 말이 시트의 '근거가 될 아이의 말'과 같은 문장들."""
    evidence = SHEET7_RESULTS["V1"].evaluation.evidence()
    quoted = {e["text"] for e in evidence if e["kind"] == "relation" and e["statement_id"].startswith("e")}
    assert quoted == {
        "메뚜기는 스스로 양분을 못 만들어서 벼 잎을 먹어",
        "개구리도 양분을 못 만드니까 메뚜기를 잡아먹고",
        "뱀도 양분을 못 만들어서 개구리를 잡아먹어",
    }


def test_state_names_cover_judgement_states():
    assert set(STATE_NAMES.values()) == set(JudgementState)


# ── 인용 검사 ──────────────────────────────────────────


def test_quote_ignores_spacing_and_punctuation():
    statements = _stmts("메뚜기는 스스로 양분을 못 만들어서, 벼 잎을 먹어!")
    found = locate(_q("e1", "메뚜기는스스로 양분을 못만들어서 벼 잎을 먹어"), statements)
    assert found is not None and found.statement_id == "e1"


def test_quote_must_exist_in_childs_words():
    statements = _stmts("메뚜기는 벼를 먹어.")
    assert locate(_q("e1", "메뚜기는 양분을 못 만들어서 벼를 먹어"), statements) is None
    assert locate(_q("e1", "   "), statements) is None
    assert locate("메뚜기는 벼를 먹어", statements) is None  # 모양이 틀린 인용


def test_quote_with_wrong_statement_id_is_found_elsewhere():
    statements = _stmts("벼는 생산자야.", "메뚜기는 벼를 먹어.")
    found = locate(_q("e1", "메뚜기는 벼를 먹어"), statements)
    assert found is not None and found.statement_id == "e2" and found.pos[0] == 1


def test_fabricated_quote_is_dropped_and_flagged():
    statements = _stmts("메뚜기는 벼를 먹어.")
    output = {
        "relations": [
            {
                "relation_id": "R1",
                "relation_quote": _q("e1", "메뚜기는 벼를 먹어"),
                "reason_quote": _q("e1", "메뚜기는 양분을 못 만들어서"),  # 아이가 하지 않은 말
                "wrong_quote": None,
            }
        ]
    }
    evaluation = evaluate(output, [R["R1"]], statements, TERMS)
    assert evaluation.state == JudgementState.CONFUSED
    assert evaluation.quote_verified is False
    assert evaluation.relations[0].rejected == ["reason"]


def test_word_list_is_not_a_relation():
    statements = _stmts("벼, 메뚜기.")
    output = {"relations": [{"relation_id": "R1", "relation_quote": _q("e1", "벼, 메뚜기")}]}
    evaluation = evaluate(output, [R["R1"]], statements, TERMS)
    assert evaluation.state == JudgementState.UNKNOWN
    assert evaluation.quote_verified is True  # 지어낸 말은 아니므로


@pytest.mark.parametrize("output", [None, "엉뚱한 답", {}, {"relations": "x"}, {"relations": [{"relation_id": "R9"}]}])
def test_broken_finder_output_counts_as_nothing_found(output):
    evaluation = evaluate(output, [R["R1"]], _stmts("메뚜기는 벼를 먹어."), TERMS)
    assert evaluation.state == JudgementState.UNKNOWN


# ── 상태 규칙 ──────────────────────────────────────────


def test_later_statement_wins():
    statements = _stmts("개구리가 벼를 먹어.", "메뚜기가 벼를 먹어.", "개구리가 벼를 먹어.")
    first_wrong = locate(_q("e1", "개구리가 벼를 먹어"), statements[:1])
    relation = locate(_q("e2", "메뚜기가 벼를 먹어"), statements)
    last_wrong = locate(_q("e3", "개구리가 벼를 먹어"), statements)
    reason = relation
    assert relation_status(relation, reason, first_wrong) == RelationStatus.CORRECT  # 고쳐 말함
    assert relation_status(relation, reason, last_wrong) == RelationStatus.WRONG  # 다시 틀리게 말함
    assert relation_status(None, None, first_wrong) == RelationStatus.WRONG
    assert relation_status(relation, None, None) == RelationStatus.NO_REASON
    assert relation_status(None, None, None) == RelationStatus.MISSING


# 시트 3에서 이유 칸이 "(이유 없어도 맞음)"인 관계 (예: 입 → 식도 이동)
MOVE = RelationInfo("RM", "입", "식도", "이동", "(이유 없어도 맞음)")


def test_reason_free_mark_is_read_from_sheet_text():
    assert MOVE.reason_needed is False
    assert RelationInfo("RX", "입", "식도", "이동", " ( 이유 없어도  맞음 ) 메모").reason_needed is False
    assert R["R1"].reason_needed is True


def test_reason_free_relation_is_correct_without_reason():
    statements = _stmts("밥을 꿀꺽 삼키면 식도로 가.")
    said = {"relation_id": "RM", "relation_quote": _q("e1", "밥을 꿀꺽 삼키면 식도로 가")}
    assert evaluate({"relations": [said]}, [MOVE], statements, TERMS).state == JudgementState.CORRECT
    # 이유가 필요한 관계와 함께 묻는 문항은, 그 관계의 이유가 없으면 여전히 헷갈림
    statements = _stmts("밥을 꿀꺽 삼키면 식도로 가.", "메뚜기는 벼를 먹어.")
    r1 = {"relation_id": "R1", "relation_quote": _q("e2", "메뚜기는 벼를 먹어")}
    assert evaluate({"relations": [said, r1]}, [MOVE, R["R1"]], statements, TERMS).state == JudgementState.CONFUSED
    # 말하지 않았거나 반대로 말하면 그대로 모름, 틀림
    assert evaluate({"relations": []}, [MOVE], statements, TERMS).state == JudgementState.UNKNOWN
    wrong = {"relation_id": "RM", "wrong_quote": _q("e1", "밥을 꿀꺽 삼키면 식도로 가")}
    assert evaluate({"relations": [wrong]}, [MOVE], statements, TERMS).state == JudgementState.WRONG
    assert relation_status(None, None, None, reason_needed=False) == RelationStatus.MISSING


def test_question_without_reason_is_correct_with_relation_only():
    # 시트 4의 '이유 필요'가 X인 문항. 같은 관계라도 다른 문항에서는 이유까지 물음
    free = replace(R["R1"], reason_optional=True)
    statements = _stmts("메뚜기는 벼를 먹어.")
    said = {"relations": [{"relation_id": "R1", "relation_quote": _q("e1", "메뚜기는 벼를 먹어")}]}
    assert evaluate(said, [R["R1"]], statements, TERMS).state == JudgementState.CONFUSED
    assert evaluate(said, [free], statements, TERMS).state == JudgementState.CORRECT
    assert evaluate({"relations": []}, [free], statements, TERMS).state == JudgementState.UNKNOWN
    assert free.as_finder_input() == R["R1"].as_finder_input()  # 아이가 이유를 말했으면 그 말도 찾음


def test_same_or_overlapping_quote_in_both_slots_is_wrong():
    # 찾는 LLM이 거꾸로 가르친 말을 맞는 말·틀린 말 양쪽에 적은 경우 (실험 A, Haiku E19). 헷갈림이 되면 AI 학생이 정답을 말함
    statements = _stmts("메뚜기가 개구리를 잡아먹어.")
    whole = locate(_q("e1", "메뚜기가 개구리를 잡아먹어."), statements)
    part = locate(_q("e1", "개구리를 잡아먹어"), statements)
    assert relation_status(whole, None, whole) == RelationStatus.WRONG  # 똑같은 인용
    assert relation_status(part, None, whole) == RelationStatus.WRONG  # 틀린 말이 맞는 말을 감쌈 (시작은 더 앞)
    assert relation_status(whole, None, part) == RelationStatus.WRONG


def test_separate_parts_of_one_statement_keep_order():
    # 한 문장 안에서 고쳐 말한 경우는 겹치지 않으므로 지금처럼 나중 말이 이김
    statements = _stmts("메뚜기가 개구리를 먹어. 아니 개구리가 메뚜기를 먹어.")
    wrong = locate(_q("e1", "메뚜기가 개구리를 먹어."), statements)
    relation = locate(_q("e1", "개구리가 메뚜기를 먹어."), statements)
    assert relation_status(relation, relation, wrong) == RelationStatus.CORRECT
    assert relation_status(wrong, wrong, relation) == RelationStatus.WRONG


def test_question_state_priority():
    S = RelationStatus
    assert question_state([S.CORRECT, S.CORRECT]) == JudgementState.CORRECT
    assert question_state([S.CORRECT, S.NO_REASON]) == JudgementState.CONFUSED
    assert question_state([S.NO_REASON, S.MISSING]) == JudgementState.UNKNOWN
    assert question_state([S.MISSING, S.WRONG]) == JudgementState.WRONG
    with pytest.raises(ValueError):
        question_state([])


def test_box_and_memo_teach_a_relation():
    """Q3(벼는 생산자): 상자에 넣고 메모로 이유를 쓰면 맞음."""
    board = {
        "cards": [{"id": "c1", "text": "벼", "memo": "햇빛으로 양분을 만들어", "x": 0, "y": 0}],
        "boxes": [{"id": "b1", "name": "생산자", "card_ids": ["c1"], "x": 0, "y": 0, "w": 1, "h": 1}],
        "lines": [],
    }
    statements = board_statements([(board, T0)])
    finder = C1.finder()
    request = {
        "question": {"id": "Q3", "prompt": ""},
        "relations": [R["R5"].as_finder_input()],
        "statements": [{"id": s.id, "source": s.source, "text": s.text} for s in statements],
    }
    evaluation = evaluate(asyncio.run(finder(request)), [R["R5"]], statements, TERMS)
    assert evaluation.state == JudgementState.CORRECT


# ── 판서 → 문장 ─────────────────────────────────────────

BOARD = {
    "cards": [
        {"id": "c1", "text": "벼", "memo": "햇빛으로 양분을 만들어", "x": 0, "y": 0},
        {"id": "c2", "text": "메뚜기", "memo": None, "x": 1, "y": 0},
    ],
    "boxes": [{"id": "b1", "name": "생산자", "card_ids": ["c1"], "x": 0, "y": 0, "w": 1, "h": 1}],
    "lines": [
        {"id": "l1", "from": "c1", "to": "c2", "label": "먹혀요"},
        {"id": "l2", "from": "b1", "to": "c2", "label": None},
    ],
}


def test_board_texts():
    assert board_texts(BOARD) == [
        "벼 -먹혀요-> 메뚜기",
        "생산자 -> 메뚜기",
        "벼 카드는 생산자 상자에 있음",
        "벼: 햇빛으로 양분을 만들어",
    ]


def test_cards_not_on_the_board_teach_nothing():
    cards = [{**c, "placed": False} if c["text"] == "벼" else c for c in BOARD["cards"]]
    assert board_texts({**BOARD, "cards": cards}) == ["생산자 -> 메뚜기"]


def test_two_way_line_is_told_apart():
    both = {**BOARD, "lines": [{**line, "direction": "both"} for line in BOARD["lines"]]}
    assert board_texts(both)[:2] == ["벼 <-먹혀요-> 메뚜기", "생산자 <-> 메뚜기"]
    # 화살표 모양이 달라도 인용은 찾습니다.
    statements = board_statements([(both, T0)])
    assert locate(_q("b1", "벼 -먹혀요-> 메뚜기"), statements) is not None


def test_moving_a_card_keeps_when_a_line_was_drawn():
    moved = {**BOARD, "cards": [{**BOARD["cards"][0], "x": 50}, BOARD["cards"][1]]}
    statements = board_statements([(BOARD, T0), (moved, T0 + timedelta(minutes=5))])
    assert {s.text: s.at for s in statements}["벼 -먹혀요-> 메뚜기"] == T0


def test_redrawn_line_gets_new_time():
    no_line = {**BOARD, "lines": BOARD["lines"][1:]}
    t2 = T0 + timedelta(minutes=10)
    statements = board_statements([(BOARD, T0), (no_line, T0 + timedelta(minutes=5)), (BOARD, t2)])
    assert {s.text: s.at for s in statements}["벼 -먹혀요-> 메뚜기"] == t2


def test_statements_in_time_order():
    later = Statement("e1", "speech", "나중 설명", T0 + timedelta(minutes=1))
    board = Statement("b1", "board", "판서", T0)
    earlier = Statement("e2", "speech", "같은 시각 설명", T0)
    assert [s.id for s in in_order([later, earlier, board])] == ["b1", "e2", "e1"]


# ── 찾는 LLM 부르기 ────────────────────────────────────


def test_call_finder_retries_then_succeeds():
    calls = []

    async def flaky(request):
        calls.append(1)
        if len(calls) == 1:
            raise RuntimeError("잠깐 오류")
        return {"relations": []}

    call = asyncio.run(call_finder(flaky, {}, timeout=1, retries=1))
    assert call.status == LlmCallStatus.OK and call.retry_count == 1


def test_call_finder_times_out():
    async def slow(request):
        await asyncio.sleep(1)
        return {}

    call = asyncio.run(call_finder(slow, {}, timeout=0.05, retries=1))
    assert call.response is None and call.status == LlmCallStatus.TIMEOUT and call.retry_count == 1


# ── DB까지: 판정하고 저장 ────────────────────────────────


@pytest.fixture
def taught(db, lesson):
    """TEST_C1에 Q1과 같은 내용을 넣고, 학생이 V1처럼 가르친 수업 + 1일차 시험."""
    for word, aliases in C1.word_terms.items():
        db.add(Keyword(lesson_id=lesson.id, word=word, aliases=aliases, sound_alikes=[]))
    for rid in ("R1", "R2", "R3"):
        r = R[rid]
        db.add(Relation(id=f"T{rid}", lesson_id=lesson.id, word_a=r.word_a, word_b=r.word_b,
                        relation_text=r.relation, reason_text=r.reason))
    db.add(Question(id="TQ1", lesson_id=lesson.id, prompt="벼가 만든 양분은 어떤 순서로 뱀까지 전해질까?",
                    answer="ㄴ", answer_reason="먹고 먹히는 순서", qtype=QuestionType.MULTIPLE_CHOICE,
                    choices={"ㄱ": "벼 → 개구리 → 뱀", "ㄴ": "벼 → 메뚜기 → 개구리 → 뱀"}))
    db.flush()
    db.add_all([QuestionRelation(question_id="TQ1", relation_id=f"TR{i}") for i in (1, 2, 3)])
    student = Student(nickname="민지", grade=5, day_offset=0)
    db.add(student)
    db.flush()
    session = TeachingSession(student_id=student.id, lesson_id=lesson.id)
    db.add(session)
    db.flush()
    db.add(BoardSnapshot(session_id=session.id, version=1, data=parse_lines(SHEET7_CASES[0].lines)))
    db.add(Explanation(session_id=session.id, purpose=ExplanationPurpose.LESSON, input_type=InputType.TEXT,
                       final_text=SHEET7_CASES[0].explanation))
    quiz = Quiz(session_id=session.id, round_no=1, due_date=date(2026, 12, 23))
    db.add(quiz)
    db.flush()
    return session, quiz


@pytest.mark.parametrize(("needed", "state"), [(True, JudgementState.CONFUSED), (False, JudgementState.CORRECT)])
def test_question_reason_needed_is_used_when_judging(db, taught, needed, state):
    session, quiz = taught
    db.get(Question, "TQ1").reason_needed = needed
    db.flush()

    async def relation_only(request):
        return {"relations": [{"relation_id": r["id"], "relation_quote": {"statement_id": s["id"], "text": s["text"]}}
                              for r in request["relations"] for s in request["statements"][:1]]}

    judgement = asyncio.run(judge_question(db, quiz_id=quiz.id, session_id=session.id, question_id="TQ1",
                                           trigger=JudgementTrigger.PRE_JUDGE, finder=relation_only))
    assert judgement.state == state


def test_judge_question_saves_judgement_and_llm_call(db, taught):
    session, quiz = taught
    judgement = asyncio.run(
        judge_question(db, quiz_id=quiz.id, session_id=session.id, question_id="TQ1",
                       trigger=JudgementTrigger.PRE_JUDGE)
    )
    assert judgement.state == JudgementState.CORRECT
    assert judgement.quote_verified is True
    assert judgement.board_snapshot_id is not None
    assert {e["relation_id"] for e in judgement.evidence} == {"TR1", "TR2", "TR3"}

    call = db.get(LlmCall, judgement.finder_call_id)
    assert call.status == LlmCallStatus.OK and call.model == "keyword-fake"
    assert [r["id"] for r in call.request["relations"]] == ["TR1", "TR2", "TR3"]
    assert call.request["statements"][0]["source"] == "board"


def test_forgotten_reexplain_uses_only_that_explanation(db, taught):
    session, quiz = taught
    redo = Explanation(session_id=session.id, purpose=ExplanationPurpose.RE_EXPLAIN,
                       input_type=InputType.TEXT, final_text="벼는 개구리가 바로 먹어.")
    db.add(redo)
    db.flush()
    judgement = asyncio.run(
        judge_question(db, quiz_id=quiz.id, session_id=session.id, question_id="TQ1",
                       trigger=JudgementTrigger.RE_EXPLAIN, only_explanation_ids=[redo.id])
    )
    assert judgement.state == JudgementState.WRONG
    assert judgement.board_snapshot_id is None


def test_finder_failure_is_logged(db, taught):
    session, quiz = taught

    async def broken(request):
        raise RuntimeError("모델 서버 오류")

    with pytest.raises(FinderUnavailable) as info:
        asyncio.run(
            judge_question(db, quiz_id=quiz.id, session_id=session.id, question_id="TQ1",
                           trigger=JudgementTrigger.PRE_JUDGE, finder=broken)
        )
    call = db.get(LlmCall, info.value.llm_call_id)
    assert call.status == LlmCallStatus.ERROR and call.retry_count == 1
    assert "모델 서버 오류" in call.response["error"]
    assert db.scalar(select(Judgement).where(Judgement.quiz_id == quiz.id)) is None


def test_finder_input_carries_line_label_examples():
    """시트 3 '선 위의 말 예시'는 찾는 LLM에 examples로 갑니다. 괄호 안내나 빈칸은 보내지 않습니다 (finder-v7)."""
    muscle = RelationInfo("R7", "근육", "뼈", "(+)", "뼈에 붙은 근육이 줄어들거나 늘어나면 뼈가 따라 움직이기 때문", "움직여요, 당겨요")
    assert muscle.as_finder_input()["examples"] == "움직여요, 당겨요"
    assert "examples" not in RelationInfo("R39", "입", "소화기관", "소속", "(이유 없어도 맞음)", "(상자에 넣어도 됨)").as_finder_input()
    assert "examples" not in MOVE.as_finder_input()

# ── 찾는 LLM 두 번 부르기 (가장 엄격한 판정을 씀) ─────────────


def _prepared(*texts: str):
    from app.judging.service import Prepared

    return Prepared("TQ1", [R["R1"]], _stmts(*texts), TERMS, None, {"question": {"id": "TQ1"}})


def _answers(*outputs):
    """부를 때마다 차례대로 답하는 가짜 찾는 LLM. Exception이면 그 호출은 실패."""
    queue = list(outputs)

    async def finder(request):
        out = queue.pop(0)
        if isinstance(out, Exception):
            raise out
        return out

    return finder


def _r1(relation=None, reason=None, wrong=None) -> dict:
    return {"relations": [{"relation_id": "R1", "relation_quote": relation, "reason_quote": reason, "wrong_quote": wrong}]}


TEXT = "메뚜기는 벼를 먹어. 메뚜기는 양분을 못 만들어서 그래."
SAID_RELATION = _q("e1", "메뚜기는 벼를 먹어")
SAID_REASON = _q("e1", "메뚜기는 양분을 못 만들어서 그래")


def test_two_calls_use_the_strictest_judgement():
    from app.judging.service import run

    # 한 번은 이유까지 찾고(맞음), 한 번은 관계만 찾음(헷갈림) → 헷갈림
    finder = _answers(_r1(SAID_RELATION, SAID_REASON), _r1(SAID_RELATION))
    judged = asyncio.run(run(_prepared(TEXT), finder, calls=2, retries=0))
    assert [e.state for e in judged.evaluations] == [JudgementState.CORRECT, JudgementState.CONFUSED]
    assert judged.chosen == 1 and judged.evaluation.state == JudgementState.CONFUSED
    assert len(judged.calls) == 2


def test_two_calls_wrong_reading_beats_correct_reading():
    from app.judging.service import run

    # 틀린 말을 '관계를 말한 곳'으로 잘못 옮긴 호출이 있어도, 다른 호출이 틀린 말로 읽으면 틀림
    finder = _answers(_r1(SAID_RELATION, SAID_REASON), _r1(wrong=SAID_RELATION))
    judged = asyncio.run(run(_prepared(TEXT), finder, calls=2, retries=0))
    assert judged.evaluation.state == JudgementState.WRONG


def test_two_calls_use_the_successful_one_when_one_fails():
    from app.judging.service import run

    finder = _answers(RuntimeError("모델 서버 오류"), _r1(SAID_RELATION, SAID_REASON))
    judged = asyncio.run(run(_prepared(TEXT), finder, calls=2, retries=0))
    assert judged.evaluations[0] is None and judged.chosen == 1
    assert judged.evaluation.state == JudgementState.CORRECT
    assert judged.calls[0].status == LlmCallStatus.ERROR


def test_two_calls_all_failing_has_no_evaluation():
    from app.judging.service import run

    finder = _answers(RuntimeError("a"), RuntimeError("b"))
    judged = asyncio.run(run(_prepared(TEXT), finder, calls=2, retries=0))
    assert judged.chosen is None and judged.evaluation is None
    assert judged.call.status == LlmCallStatus.ERROR


def test_keyword_finder_is_called_once():
    from app.judging.finder import KeywordFinder
    from app.judging.service import run

    judged = asyncio.run(run(_prepared(TEXT), KeywordFinder({}, [])))
    assert len(judged.calls) == 1


def test_two_calls_are_both_logged_and_judgement_points_to_the_used_one(db, taught):
    from app.judging.service import prepare, run, save

    session, quiz = taught
    prepared = prepare(db, session_id=session.id, question_id="TQ1")
    finder = _answers(RuntimeError("모델 서버 오류"), {"relations": []})
    judged = asyncio.run(run(prepared, finder, calls=2, retries=0))
    judgement = save(db, judged, quiz_id=quiz.id, trigger=JudgementTrigger.PRE_JUDGE, finder=finder)
    calls = db.scalars(select(LlmCall).where(LlmCall.session_id == session.id).order_by(LlmCall.id)).all()
    assert [c.status for c in calls[-2:]] == [LlmCallStatus.ERROR, LlmCallStatus.OK]
    assert judgement.finder_call_id == calls[-1].id

