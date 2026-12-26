"""시트 검사 테스트 (DB 없이 돌아갑니다). 실행: backend 폴더에서 .venv\\Scripts\\pytest"""

import pytest

from app.content_import.reader import SheetFormatError, read_workbook
from app.content_import.validate import validate
from app.models.enums import QuestionPurpose, QuestionType, Speaker
from tests.example_workbook import build_workbook, example_data

Q_COLS = {name: i for i, name in enumerate([
    "id", "lesson_id", "prompt", "answer", "answer_reason", "relation_ids", "qtype",
    "1", "2", "3", "4", "hint", "hint_keyword", "purpose", "concept", "reason_needed",
])}


def run(tmp_path, data):
    path = tmp_path / "sheet.xlsx"
    build_workbook(data, path)
    return validate(read_workbook(path))


def messages(issues):
    return [i.message for i in issues]


def test_example_passes_and_is_converted(tmp_path):
    result = run(tmp_path, example_data())
    assert result.errors == []

    b = result.bundle
    assert b.lesson_ids == ["C1"]
    assert b.lessons[0]["lesson_no"] == 1
    assert len(b.lessons[0]["recall_questions"]) == 3
    assert len(b.keywords) == 9
    assert b.keywords[0]["aliases"] == ["쌀", "벼이삭", "벼들"]

    assert b.keywords[6]["confusables"] == ["소비자"]

    q1, q2, q3, q4 = b.questions
    assert q1["qtype"] == QuestionType.MULTIPLE_CHOICE
    assert q1["answer"] == "2"  # 엑셀이 준 2.0
    assert q1["choices"]["2"] == "벼 → 메뚜기 → 개구리 → 뱀"
    assert q2["choices"] is None
    assert q3["answer"] == "O"
    assert [q["purpose"] for q in b.questions] == [QuestionPurpose.QUIZ] * 3 + [QuestionPurpose.BASIC]
    assert {(r["question_id"], r["relation_id"]) for r in b.question_relations} == {
        ("Q1", "R1"), ("Q1", "R2"), ("Q1", "R3"), ("Q2", "R2"), ("Q3", "R5"), ("Q4", "R6"),
    }
    assert q1["concept_explanation"].startswith("식물이 만든 양분은") and q2["concept_explanation"] is None
    assert [m["wrong_answer"] for m in b.misconceptions[:2]] == ["1", "3"]
    assert b.fixed_lines[3]["speaker"] == Speaker.STUDENT
    assert b.skipped_lessons == []


def test_example_warns_about_small_lesson(tmp_path):
    warnings = messages(run(tmp_path, example_data()).warnings)
    assert any("정답 관계가 6개" in w for w in warnings)
    assert any("쪽지 시험 문항이 3개" in w for w in warnings)
    assert any("기본 문제가 1개" in w for w in warnings)
    # 오개념은 쪽지시험 문항에만 필요합니다.
    assert not any("Q4" in i.where for i in run(tmp_path, example_data()).warnings)


def test_example_lesson_is_skipped_with_all_its_rows(tmp_path):
    data = example_data()
    data["1 차시"][0][11] = "작성 예시 차시"
    result = run(tmp_path, data)
    assert result.bundle.skipped_lessons == ["C1"]
    assert result.bundle.keywords == [] and result.bundle.questions == [] and result.bundle.misconceptions == []
    # 다른 탭의 C1 줄은 오류 없이 조용히 건너뜁니다.
    assert messages(result.errors) == ["차시가 하나도 없습니다."]


def test_every_question_needs_relations(tmp_path):
    # 쪽지 시험도 기본 문제도 AI 학생이 풀기 때문에 '필요한 관계'가 있어야 합니다.
    for row in (1, 3):  # Q2 쪽지 시험, Q4 기본 문제
        data = example_data()
        data["4 문항"][row][Q_COLS["relation_ids"]] = "-"
        assert any("필요한 관계" in m for m in messages(run(tmp_path, data).errors))


def test_concept_explanation_column_is_optional(tmp_path):
    from openpyxl import load_workbook

    path = tmp_path / "sheet.xlsx"
    build_workbook(example_data(), path)
    wb = load_workbook(path)
    ws = wb["4 문항"]
    ws.delete_cols(Q_COLS["concept"] + 1)  # 기획팀이 아직 '힌트 문장 2' 칸을 만들지 않은 시트
    wb.save(path)
    rows = read_workbook(path)["4 문항"]
    assert all(r.values["concept_explanation"] is None for r in rows)
    assert all(r.values["purpose"] for r in rows)  # 다른 칸은 그대로 읽힘


@pytest.mark.parametrize("header", ["힌트 문장 2 (추가)", "개념 설명"])
def test_concept_explanation_column_other_names(tmp_path, header):
    from openpyxl import load_workbook

    path = tmp_path / "sheet.xlsx"
    build_workbook(example_data(), path)
    wb = load_workbook(path)
    wb["4 문항"].cell(row=1, column=Q_COLS["concept"] + 1, value=header)
    wb.save(path)
    rows = read_workbook(path)["4 문항"]
    assert rows[0].values["concept_explanation"].startswith("식물이 만든 양분은")


def test_confusables_column_is_optional(tmp_path):
    from openpyxl import load_workbook

    path = tmp_path / "sheet.xlsx"
    build_workbook(example_data(), path)
    wb = load_workbook(path)
    wb["2 핵심 단어"].delete_cols(5)  # 2026-12-23 시트에서 빠진 '헷갈리는 말 (되묻기용)'
    wb.save(path)
    result = validate(read_workbook(path))
    assert result.errors == []
    assert all(k["confusables"] == [] for k in result.bundle.keywords)
    assert result.bundle.keywords[6]["memo"] == "상자 이름으로 쓰일 수 있음"  # 뒤 칸은 그대로 읽힘


def test_reason_needed_column(tmp_path):
    from app.judging.cases import LessonContent

    data = example_data()
    for row, mark in zip(data["4 문항"], ["O", None, "x", None]):
        row += [None] * (Q_COLS["reason_needed"] + 1 - len(row))
        row[Q_COLS["reason_needed"]] = mark
    result = run(tmp_path, data)
    assert result.errors == []
    assert [q["reason_needed"] for q in result.bundle.questions] == [True, True, False, True]  # 비어 있으면 이유까지 물음
    relations = LessonContent.from_bundle(result.bundle).relations_by_question
    assert [r.reason_needed for r in relations["Q3"]] == [False]
    assert all(r.reason_needed for r in relations["Q1"])

    data["4 문항"][0][Q_COLS["reason_needed"]] = "아마도"
    assert any("'이유 필요'" in m for m in messages(run(tmp_path, data).errors))


def test_reason_needed_column_is_optional(tmp_path):
    from openpyxl import load_workbook

    path = tmp_path / "sheet.xlsx"
    build_workbook(example_data(), path)
    wb = load_workbook(path)
    wb["4 문항"].delete_cols(Q_COLS["reason_needed"] + 1)  # 아직 '이유 필요' 칸이 없는 시트
    wb.save(path)
    assert all(q["reason_needed"] for q in validate(read_workbook(path)).bundle.questions)


def test_unknown_purpose_is_an_error(tmp_path):
    data = example_data()
    data["4 문항"][0][Q_COLS["purpose"]] = "숙제"
    assert any("'용도'" in m for m in messages(run(tmp_path, data).errors))


def test_hint_keyword_written_as_alias_is_stored_as_standard_word(tmp_path):
    data = example_data()
    data["4 문항"][1][Q_COLS["hint_keyword"]] = "참 개구리"  # 다른 표현 '참개구리'를 띄어 씀
    result = run(tmp_path, data)
    assert result.errors == []
    assert result.bundle.questions[1]["hint_keyword"] == "개구리"


def test_misconception_answer_dont_know_and_bad_choice(tmp_path):
    data = example_data()
    data["5 흔한 오개념"][0][3] = "모름"
    data["5 흔한 오개념"][1][3] = "1 또는 4"
    result = run(tmp_path, data)
    assert result.errors == []  # 오개념 줄의 문제는 그 줄만 빼고 알립니다
    m = {x["id"]: x for x in result.bundle.misconceptions}
    assert m["M1"]["wrong_answer"] == "모르겠어요"
    assert "M2" not in m
    assert any("1 또는 4" in w for w in messages(result.warnings))


def test_misconception_answer_cannot_be_the_correct_answer(tmp_path):
    data = example_data()
    data["5 흔한 오개념"][3][3] = "o"  # Q3의 정답 O
    result = run(tmp_path, data)
    assert "M4" not in [x["id"] for x in result.bundle.misconceptions]
    assert any("정답(O)과 같습니다" in w for w in messages(result.warnings))


def test_unknown_relation_id_is_an_error(tmp_path):
    data = example_data()
    data["4 문항"][1][Q_COLS["relation_ids"]] = "R2, R99"
    result = run(tmp_path, data)
    assert any("R99" in m for m in messages(result.errors))
    # 오류 난 문항(Q2)의 오개념(M3)도 넣지 않습니다.
    assert "M3" not in [m["id"] for m in result.bundle.misconceptions]


def test_multiple_choice_answer_must_be_a_filled_choice(tmp_path):
    data = example_data()
    data["4 문항"][0][Q_COLS["answer"]] = 5.0
    assert any("객관식 정답" in m for m in messages(run(tmp_path, data).errors))


def test_hint_keyword_must_be_a_keyword(tmp_path):
    data = example_data()
    data["4 문항"][1][Q_COLS["hint_keyword"]] = "호랑이"
    assert any("호랑이" in m for m in messages(run(tmp_path, data).errors))


def test_duplicate_relation_id_is_an_error(tmp_path):
    data = example_data()
    data["3 정답 관계"].append(list(data["3 정답 관계"][0]))
    assert any("두 번" in m for m in messages(run(tmp_path, data).errors))


def test_keyword_in_today_question_is_flagged(tmp_path):
    data = example_data()
    data["1 차시"][0][4] = "메뚜기는 무엇을 먹을까?"
    assert any("메뚜기" in m for m in messages(run(tmp_path, data).warnings))


def test_one_letter_keyword_is_flagged_only_as_a_word(tmp_path):
    data = example_data()
    data["1 차시"][0][4] = "매일 보는 숲속 생물들은 어떻게 살아갈까?"  # '매일'의 매는 핵심 단어 '매'가 아님
    assert not any("오늘의 질문" in i.where for i in run(tmp_path, data).warnings)
    data["1 차시"][0][4] = "숲속에서 매는 무엇을 먹을까?"
    assert any("오늘의 질문" in i.where for i in run(tmp_path, data).warnings)


def test_renamed_column_is_reported(tmp_path):
    path = tmp_path / "sheet.xlsx"
    build_workbook(example_data(), path)
    from openpyxl import load_workbook

    wb = load_workbook(path)
    wb["3 정답 관계"]["E1"] = "관계 설명"  # 원래 '관계'
    wb.save(path)
    with pytest.raises(SheetFormatError, match="관계"):
        read_workbook(path)
