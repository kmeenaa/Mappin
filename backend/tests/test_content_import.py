"""시트 검사 테스트 (DB 없이 돌아갑니다). 실행: backend 폴더에서 .venv\\Scripts\\pytest"""

import pytest

from app.content_import.reader import SheetFormatError, read_workbook
from app.content_import.validate import validate
from app.models.enums import QuestionType, Speaker
from tests.example_workbook import build_workbook, example_data

Q_COLS = {name: i for i, name in enumerate([
    "id", "lesson_id", "prompt", "answer", "answer_reason", "relation_ids", "qtype",
    "ㄱ", "ㄴ", "ㄷ", "ㄹ", "hint", "hint_keyword", "leak1", "leak2",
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

    q1, q2, q3 = b.questions
    assert q1["qtype"] == QuestionType.MULTIPLE_CHOICE
    assert q1["choices"]["ㄴ"] == "벼 → 메뚜기 → 개구리 → 뱀"
    assert q2["choices"] is None
    assert q3["answer"] == "O"
    assert {(r["question_id"], r["relation_id"]) for r in b.question_relations} == {
        ("Q1", "R1"), ("Q1", "R2"), ("Q1", "R3"), ("Q2", "R2"), ("Q3", "R5"),
    }
    assert b.fixed_lines[3]["speaker"] == Speaker.STUDENT


def test_example_warns_about_small_lesson_and_missing_leak_review(tmp_path):
    warnings = messages(run(tmp_path, example_data()).warnings)
    assert any("정답 관계가 6개" in w for w in warnings)
    assert any("문항이 3개" in w for w in warnings)
    assert any("누설 검토" in w for w in warnings)


def test_unknown_relation_id_is_an_error(tmp_path):
    data = example_data()
    data["4 문항"][1][Q_COLS["relation_ids"]] = "R2, R99"
    result = run(tmp_path, data)
    assert any("R99" in m for m in messages(result.errors))
    # 오류 난 문항(Q2)의 오개념(M3)도 넣지 않습니다.
    assert "M3" not in [m["id"] for m in result.bundle.misconceptions]


def test_multiple_choice_answer_must_be_a_filled_choice(tmp_path):
    data = example_data()
    data["4 문항"][0][Q_COLS["answer"]] = "ㅁ"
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


def test_renamed_column_is_reported(tmp_path):
    path = tmp_path / "sheet.xlsx"
    build_workbook(example_data(), path)
    from openpyxl import load_workbook

    wb = load_workbook(path)
    wb["3 정답 관계"]["E1"] = "관계 설명"  # 원래 '관계'
    wb.save(path)
    with pytest.raises(SheetFormatError, match="관계"):
        read_workbook(path)
