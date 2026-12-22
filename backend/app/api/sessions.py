"""수업: 시작, 이어 하기, 판서 저장, 설명 저장, 수업 끝."""

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import exists, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.common import get_lesson, get_session, get_student
from app.clock import now_kst, today_for
from app.db import get_db
from app.models import BoardSnapshot, Explanation, Quiz, QuizRoundConfig, TeachingSession
from app.models.enums import ExplanationPurpose, SessionStatus
from app.schemas import (
    Board,
    BoardOut,
    BoardSaved,
    ExplanationCreate,
    ExplanationOut,
    QuizScheduled,
    SessionCreate,
    SessionDetail,
    SessionFinished,
    SessionOut,
)

router = APIRouter(prefix="/sessions", tags=["수업"])

FIRST_ROUND = 1


def _find_session(db: Session, student_id: int, lesson_id: str) -> TeachingSession | None:
    return db.scalar(
        select(TeachingSession).where(
            TeachingSession.student_id == student_id, TeachingSession.lesson_id == lesson_id
        )
    )


def _latest_board(db: Session, session_id: int) -> BoardSnapshot | None:
    return db.scalar(
        select(BoardSnapshot)
        .where(BoardSnapshot.session_id == session_id)
        .order_by(BoardSnapshot.version.desc())
        .limit(1)
    )


@router.post(
    "",
    status_code=201,
    response_model=SessionOut,
    responses={200: {"description": "이미 시작한 수업이 있어서 그 수업을 돌려줌"}},
)
def start_session(body: SessionCreate, response: Response, db: Session = Depends(get_db)):
    """수업을 시작합니다. 학생은 차시 하나에 수업 하나만 가지므로, 이미 있으면 그 수업을 돌려줍니다."""
    get_student(db, body.student_id)
    get_lesson(db, body.lesson_id)

    existing = _find_session(db, body.student_id, body.lesson_id)
    if existing is None:
        session = TeachingSession(student_id=body.student_id, lesson_id=body.lesson_id)
        db.add(session)
        try:
            db.commit()
        except IntegrityError:
            # 같은 순간에 두 번 눌린 경우: 먼저 만들어진 수업을 씁니다.
            db.rollback()
            existing = _find_session(db, body.student_id, body.lesson_id)
        else:
            db.refresh(session)
            return session
    response.status_code = 200
    return existing


@router.get("/{session_id}", response_model=SessionDetail)
def read_session(session_id: int, db: Session = Depends(get_db)) -> SessionDetail:
    """이어 하기: 수업 정보, 마지막 판서, 지금까지 수업 중에 한 설명(오래된 것부터)."""
    session = get_session(db, session_id)
    latest = _latest_board(db, session_id)
    explanations = db.scalars(
        select(Explanation)
        .where(
            Explanation.session_id == session_id,
            Explanation.purpose == ExplanationPurpose.LESSON,
        )
        .order_by(Explanation.created_at, Explanation.id)
    ).all()
    return SessionDetail(
        session=SessionOut.model_validate(session),
        board=(
            BoardOut(version=latest.version, data=Board.model_validate(latest.data), saved_at=latest.created_at)
            if latest
            else None
        ),
        explanations=[ExplanationOut.model_validate(e) for e in explanations],
    )


@router.put("/{session_id}/board", response_model=BoardSaved)
def save_board(session_id: int, board: Board, db: Session = Depends(get_db)) -> BoardSaved:
    """판서 전체를 저장합니다. 이전 판서와 같으면 새 버전을 만들지 않으니 자주 보내도 됩니다."""
    get_session(db, session_id, lock=True)
    data = board.model_dump(mode="json", by_alias=True)
    latest = _latest_board(db, session_id)
    if latest is not None and latest.data == data:
        db.rollback()  # 잠금만 풀고 끝
        return BoardSaved(version=latest.version, changed=False)

    version = (latest.version if latest else 0) + 1
    db.add(BoardSnapshot(session_id=session_id, version=version, data=data))
    db.commit()
    return BoardSaved(version=version, changed=True)


@router.post("/{session_id}/explanations", status_code=201, response_model=ExplanationOut)
def add_explanation(
    session_id: int, body: ExplanationCreate, db: Session = Depends(get_db)
) -> Explanation:
    """수업 중 설명을 저장합니다. 음성이면 들린 그대로(raw_text)와 보정한 글(corrected_text)도 함께 보냅니다."""
    session = get_session(db, session_id)
    if session.status == SessionStatus.DONE:
        raise HTTPException(409, "이미 끝난 수업입니다.")
    explanation = Explanation(
        session_id=session_id,
        purpose=ExplanationPurpose.LESSON,
        input_type=body.input_type,
        raw_text=body.raw_text,
        corrected_text=body.corrected_text,
        final_text=body.final_text.strip(),
    )
    db.add(explanation)
    db.commit()
    db.refresh(explanation)
    return explanation


@router.post("/{session_id}/finish", response_model=SessionFinished)
def finish_session(session_id: int, db: Session = Depends(get_db)) -> SessionFinished:
    """수업을 끝내고 1일차 쪽지시험을 예약합니다. 이미 끝난 수업이면 예약된 시험을 그대로 돌려줍니다."""
    session = get_session(db, session_id, lock=True)

    if session.status != SessionStatus.DONE:
        taught = db.scalar(
            select(
                exists().where(BoardSnapshot.session_id == session_id)
                | exists().where(Explanation.session_id == session_id)
            )
        )
        if not taught:
            raise HTTPException(409, "아직 판서나 설명이 없어서 수업을 끝낼 수 없습니다.")

        config = db.get(QuizRoundConfig, FIRST_ROUND)
        if config is None:
            raise HTTPException(500, "쪽지시험 회차 설정(quiz_round_config)이 없습니다.")
        student = get_student(db, session.student_id)
        quiz = Quiz(
            session_id=session_id,
            round_no=FIRST_ROUND,
            due_date=today_for(student.day_offset) + timedelta(days=config.day_after),
        )
        session.status = SessionStatus.DONE
        session.finished_at = now_kst()
        db.add(quiz)
        db.commit()
        db.refresh(quiz)
    else:
        quiz = db.scalar(
            select(Quiz).where(Quiz.session_id == session_id, Quiz.round_no == FIRST_ROUND)
        )
        if quiz is None:
            raise HTTPException(500, "끝난 수업인데 1일차 쪽지시험이 없습니다.")

    return SessionFinished(
        session=SessionOut.model_validate(session), quiz=QuizScheduled.model_validate(quiz)
    )

