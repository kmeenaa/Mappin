"""학생 만들기와 첫 화면(홈)."""

from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.common import get_student, student_out
from app.clock import today_for
from app.db import get_db
from app.models import Lesson, Quiz, Student, TeachingSession
from app.models.enums import QuizStatus
from app.schemas import HomeLesson, HomeOut, HomeQuiz, StudentCreate, StudentOut

router = APIRouter(prefix="/students", tags=["학생"])


def _home_quiz(quiz: Quiz, lesson_id: str, today: date) -> HomeQuiz:
    return HomeQuiz(
        quiz_id=quiz.id,
        session_id=quiz.session_id,
        lesson_id=lesson_id,
        round_no=quiz.round_no,
        due_date=quiz.due_date,
        status=quiz.status,
        is_overdue=quiz.status in (QuizStatus.SCHEDULED, QuizStatus.IN_PROGRESS) and quiz.due_date < today,
    )


@router.post("", status_code=201, response_model=StudentOut)
def create_student(body: StudentCreate, db: Session = Depends(get_db)) -> StudentOut:
    """보호자 없는 시험용 학생을 만듭니다. 실제 아이는 POST /children으로 만듭니다."""
    student = Student(nickname=body.nickname.strip(), grade=body.grade, day_offset=0)
    db.add(student)
    db.commit()
    return student_out(student)


@router.get("/{student_id}", response_model=StudentOut)
def read_student(student_id: int, db: Session = Depends(get_db)) -> StudentOut:
    return student_out(get_student(db, student_id))


@router.get("/{student_id}/home", response_model=HomeOut)
def read_home(student_id: int, db: Session = Depends(get_db)) -> HomeOut:
    """첫 화면: 서버 기준 오늘, 차시 목록과 진행 상태, 오늘 볼 쪽지시험."""
    student = get_student(db, student_id)
    today = today_for(student.day_offset)

    sessions = {
        s.lesson_id: s
        for s in db.scalars(select(TeachingSession).where(TeachingSession.student_id == student_id))
    }
    lessons = [
        HomeLesson(
            id=lesson.id,
            unit_name=lesson.unit_name,
            lesson_no=lesson.lesson_no,
            session_id=sessions[lesson.id].id if lesson.id in sessions else None,
            status=sessions[lesson.id].status.value if lesson.id in sessions else "not_started",
        )
        for lesson in db.scalars(select(Lesson).order_by(Lesson.lesson_no, Lesson.id))
    ]

    due_rows = db.execute(
        select(Quiz, TeachingSession.lesson_id)
        .join(TeachingSession, Quiz.session_id == TeachingSession.id)
        .where(
            TeachingSession.student_id == student_id,
            Quiz.status.in_([QuizStatus.SCHEDULED, QuizStatus.IN_PROGRESS]),  # 끝냈거나 건너뛴 시험은 빠짐
            Quiz.due_date <= today,
        )
        .order_by(Quiz.due_date, Quiz.id)
    ).all()
    due_quizzes = [_home_quiz(quiz, lesson_id, today) for quiz, lesson_id in due_rows]

    return HomeOut(student=student_out(student), today=today, lessons=lessons, due_quizzes=due_quizzes)


@router.get("/{student_id}/quizzes", response_model=list[HomeQuiz])
def read_quizzes(student_id: int, db: Session = Depends(get_db)) -> list[HomeQuiz]:
    """이 학생의 모든 시험(기본 문제 포함)을 볼 날짜 순서로. 아직 볼 날이 안 된 시험, 끝낸 시험, 건너뛴 시험도 들어 있습니다.

    학습계획표와 지난 판서 목록이 씁니다. 문항은 GET /quizzes/{id}로 봅니다.
    """
    today = today_for(get_student(db, student_id).day_offset)
    rows = db.execute(
        select(Quiz, TeachingSession.lesson_id)
        .join(TeachingSession, Quiz.session_id == TeachingSession.id)
        .where(TeachingSession.student_id == student_id)
        .order_by(Quiz.due_date, Quiz.id)
    ).all()
    return [_home_quiz(quiz, lesson_id, today) for quiz, lesson_id in rows]
