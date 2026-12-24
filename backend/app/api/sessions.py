"""수업: 시작, 이어 하기, 판서 저장, 설명 저장·고치기, 수업 끝."""

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import exists, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.common import get_lesson, get_session, get_student
from app.clock import now_kst, today_for
from app.coverage import Coverage, session_coverage
from app.db import get_db
from app.models import BoardSnapshot, Explanation, Quiz, QuizRoundConfig, TeachingSession
from app.models.enums import ExplanationPurpose, SessionStatus
from app.quiz.rounds import BASIC_ROUND, FIRST_ROUND
from app.schemas import (
    Board,
    BoardOut,
    BoardSaved,
    ExplanationOut,
    KeywordCoverage,
    LessonExplanationIn,
    QuizScheduled,
    SessionCreate,
    SessionDetail,
    SessionFinished,
    SessionOut,
)

router = APIRouter(prefix="/sessions", tags=["수업"])



def _find_session(db: Session, student_id: int, lesson_id: str) -> TeachingSession | None:
    return db.scalar(
        select(TeachingSession).where(
            TeachingSession.student_id == student_id, TeachingSession.lesson_id == lesson_id
        )
    )


def _coverage_out(c: Coverage) -> KeywordCoverage:
    return KeywordCoverage(
        filled=c.filled, total=c.total, needed=c.needed, left=c.left, passed=c.passed, counted_ids=c.counted_ids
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
        coverage=_coverage_out(session_coverage(db, session_id, session.lesson_id)),
    )


@router.put("/{session_id}/board", response_model=BoardSaved)
def save_board(session_id: int, board: Board, db: Session = Depends(get_db)) -> BoardSaved:
    """판서 전체를 저장합니다. 이전 판서와 같으면 새 버전을 만들지 않으니 자주 보내도 됩니다.

    응답의 coverage로 핵심 단어를 몇 개 채웠는지 알려 줍니다. 90%를 채워야 설명으로 넘어갈 수 있습니다.
    """
    session = get_session(db, session_id, lock=True)
    data = board.model_dump(mode="json", by_alias=True)
    latest = _latest_board(db, session_id)
    if latest is not None and latest.data == data:
        db.rollback()  # 잠금만 풀고 끝
        coverage = session_coverage(db, session_id, session.lesson_id)
        return BoardSaved(version=latest.version, changed=False, coverage=_coverage_out(coverage))

    version = (latest.version if latest else 0) + 1
    db.add(BoardSnapshot(session_id=session_id, version=version, data=data))
    db.commit()
    coverage = session_coverage(db, session_id, session.lesson_id)
    return BoardSaved(version=version, changed=True, coverage=_coverage_out(coverage))


@router.post("/{session_id}/explanations", status_code=201, response_model=ExplanationOut)
def add_explanation(
    session_id: int, body: LessonExplanationIn, db: Session = Depends(get_db)
) -> Explanation:
    """수업 중 설명을 저장합니다. 음성이면 들린 그대로(raw_text)와 보정한 글(corrected_text)도 함께 보냅니다.

    질문받기(AI 학생이 판서의 선 하나를 물음)에 대한 답이면 그 선의 id를 line_id로 보냅니다.

    판서에 핵심 단어를 90% 이상 채워야 설명할 수 있습니다. 모자라면 409로 몇 개 더 필요한지 알려 줍니다.
    """
    session = get_session(db, session_id)
    if session.status == SessionStatus.DONE:
        raise HTTPException(409, "이미 끝난 수업입니다.")
    coverage = session_coverage(db, session_id, session.lesson_id)
    if not coverage.passed:
        raise HTTPException(
            409,
            f"교과서에서 중요한 낱말을 {coverage.left}개 더 찾아 카드로 써 볼까? "
            f"(지금 {coverage.filled}개, 설명하려면 {coverage.needed}개)",
        )
    explanation = Explanation(
        session_id=session_id,
        purpose=ExplanationPurpose.LESSON,
        input_type=body.input_type,
        raw_text=body.raw_text,
        corrected_text=body.corrected_text,
        final_text=body.final_text.strip(),
        line_id=body.line_id,
    )
    db.add(explanation)
    db.commit()
    db.refresh(explanation)
    return explanation


@router.put("/{session_id}/explanations/{explanation_id}", response_model=ExplanationOut)
def edit_explanation(
    session_id: int, explanation_id: int, body: LessonExplanationIn, db: Session = Depends(get_db)
) -> Explanation:
    """보낸 수업 중 설명을 고칩니다 (말 고치기 연필). 저장할 때처럼 글을 모두 다시 보냅니다.

    판정은 쪽지시험 때 하므로 수업이 끝나기 전까지는 고쳐도 됩니다. 끝난 수업이면 409입니다.
    line_id를 빼고 보내면 처음 저장한 값을 그대로 둡니다.
    """
    session = get_session(db, session_id, lock=True)  # 수업 끝내기와 겹치지 않게
    explanation = db.get(Explanation, explanation_id)
    if (
        explanation is None
        or explanation.session_id != session_id
        or explanation.purpose != ExplanationPurpose.LESSON
    ):
        raise HTTPException(404, "설명을 찾을 수 없습니다.")
    if session.status == SessionStatus.DONE:
        raise HTTPException(409, "이미 끝난 수업이라 설명을 고칠 수 없어요.")
    explanation.input_type = body.input_type
    explanation.raw_text = body.raw_text
    explanation.corrected_text = body.corrected_text
    explanation.final_text = body.final_text.strip()
    if "line_id" in body.model_fields_set:
        explanation.line_id = body.line_id
    db.commit()
    db.refresh(explanation)
    return explanation


@router.post("/{session_id}/finish", response_model=SessionFinished)
def finish_session(session_id: int, db: Session = Depends(get_db)) -> SessionFinished:
    """수업을 끝내고 시험을 모두 예약합니다: 오늘 풀 기본 문제(0회차)와 1일·7일·30일 뒤 쪽지시험.

    앞 회차를 건너뛰어도 다음 회차는 그대로 남습니다 (PRD 3-7). 응답에는 기본 문제와 1회차만 담습니다.
    이미 끝난 수업이면 만들어 둔 시험을 그대로 돌려줍니다.
    """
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

        today = today_for(get_student(db, session.student_id).day_offset)
        configs = list(db.scalars(select(QuizRoundConfig).order_by(QuizRoundConfig.round_no)))
        missing = {BASIC_ROUND, FIRST_ROUND} - {c.round_no for c in configs}
        if missing:
            raise HTTPException(500, f"시험 회차 설정(quiz_round_config)에 {sorted(missing)}회차가 없습니다.")
        for config in configs:
            db.add(Quiz(session_id=session_id, round_no=config.round_no, due_date=today + timedelta(days=config.day_after)))
        session.status = SessionStatus.DONE
        session.finished_at = now_kst()
        db.commit()

    quizzes = {q.round_no: q for q in db.scalars(select(Quiz).where(Quiz.session_id == session_id))}
    if FIRST_ROUND not in quizzes:
        raise HTTPException(500, "끝난 수업인데 1일차 쪽지시험이 없습니다.")
    basic = quizzes.get(BASIC_ROUND)
    return SessionFinished(
        session=SessionOut.model_validate(session),
        basic_quiz=QuizScheduled.model_validate(basic) if basic else None,
        quiz=QuizScheduled.model_validate(quizzes[FIRST_ROUND]),
    )

