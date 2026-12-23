"""시트 내용을 DB에 넣는 부분 테스트 (dev DB에 연결하지만 끝나면 되돌립니다)."""

from sqlalchemy.orm import Session

from app.content_import.validate import ContentBundle
from app.content_import.writer import write_bundle
from app.models import Lesson, Question, Relation, Student, TeachingSession
from app.models.enums import QuestionPurpose, QuestionType


def _lesson(lesson_id: str) -> dict:
    return {"id": lesson_id, "unit_name": "테스트 단원", "lesson_no": 1, "title": lesson_id,
            "today_question": "오늘의 질문", "recall_questions": [], "standard_code": None,
            "source_ref": None, "author": None, "memo": None}


def _example_bundle() -> ContentBundle:
    """예시 차시 TEST_EX: 관계 TEST_R1, 문항 TEST_Q1"""
    return ContentBundle(
        lessons=[_lesson("TEST_EX")],
        relations=[{"id": "TEST_R1", "lesson_id": "TEST_EX", "word_a": "벼", "word_b": "메뚜기",
                    "relation_text": "먹힌다", "reason_text": "양분", "line_label_example": None}],
        questions=[{"id": "TEST_Q1", "lesson_id": "TEST_EX", "prompt": "지문", "answer": "O",
                    "answer_reason": "이유", "qtype": QuestionType.OX, "purpose": QuestionPurpose.QUIZ,
                    "choices": None, "hint_template": None, "hint_keyword": None}],
        question_relations=[{"question_id": "TEST_Q1", "relation_id": "TEST_R1"}],
    )


def _real_bundle() -> ContentBundle:
    """예시 차시를 건너뛰고, 진짜 차시 TEST_REAL이 같은 관계ID TEST_R1을 씀"""
    return ContentBundle(
        lessons=[_lesson("TEST_REAL")],
        relations=[{"id": "TEST_R1", "lesson_id": "TEST_REAL", "word_a": "근육", "word_b": "뼈",
                    "relation_text": "당긴다", "reason_text": "붙어 있어서", "line_label_example": None}],
        skipped_lessons=["TEST_EX"],
    )


def test_example_lesson_is_removed_before_its_ids_are_reused(db: Session):
    write_bundle(db, _example_bundle())
    db.flush()

    report = write_bundle(db, _real_bundle())
    db.flush()
    db.expire_all()

    assert db.get(Lesson, "TEST_EX") is None
    assert db.get(Question, "TEST_Q1") is None  # 예시 차시의 문항도 함께 지워짐
    assert db.get(Relation, "TEST_R1").lesson_id == "TEST_REAL"
    assert report.tables["lesson"].deleted == 1


def test_example_lesson_with_teaching_records_is_kept(db: Session):
    write_bundle(db, _example_bundle())
    student = Student(nickname="테스트")
    db.add(student)
    db.flush()
    db.add(TeachingSession(student_id=student.id, lesson_id="TEST_EX"))
    db.flush()

    bundle = _real_bundle()
    bundle.relations[0]["id"] = "TEST_R2"  # 예시 차시가 남으므로 다른 ID로
    report = write_bundle(db, bundle)

    assert db.get(Lesson, "TEST_EX") is not None
    assert report.tables["lesson"].kept == ["TEST_EX"]
