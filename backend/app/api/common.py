"""여러 API가 같이 쓰는 도우미."""

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.clock import today_for
from app.models import Lesson, Student, TeachingSession
from app.schemas import StudentOut


def get_student(db: Session, student_id: int) -> Student:
    student = db.get(Student, student_id)
    if student is None:
        raise HTTPException(404, "학생을 찾을 수 없습니다.")
    return student


def get_lesson(db: Session, lesson_id: str) -> Lesson:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None:
        raise HTTPException(404, "차시를 찾을 수 없습니다.")
    return lesson


def get_session(db: Session, session_id: int, *, lock: bool = False) -> TeachingSession:
    """lock=True면 이 요청이 끝날 때까지 같은 수업을 바꾸는 다른 요청이 기다립니다."""
    session = db.get(TeachingSession, session_id, with_for_update=lock)
    if session is None:
        raise HTTPException(404, "수업을 찾을 수 없습니다.")
    return session


def student_out(student: Student) -> StudentOut:
    return StudentOut(
        id=student.id,
        nickname=student.nickname,
        grade=student.grade,
        today=today_for(student.day_offset),
    )
