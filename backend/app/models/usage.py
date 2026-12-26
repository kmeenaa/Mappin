"""사용 기록 테이블: 아이가 수업하고 쪽지시험을 보면서 쌓이는 기록. docs/ERD.md 참고."""

from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Identity,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models.enums import (
    AnswerState,
    ChildMark,
    ExplanationPurpose,
    InputType,
    JudgementState,
    JudgementTrigger,
    LlmCallStatus,
    LlmRole,
    QuizStatus,
    SessionStatus,
    enum_type,
)


def _id() -> Mapped[int]:
    return mapped_column(BigInteger, Identity(), primary_key=True)


def _created_at() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now())


class Student(Base):
    """아이 프로필(화면의 '선생님'). 아이가 가르치는 AI 학생은 pet_으로 시작하는 칸에 둡니다."""

    __tablename__ = "student"

    id: Mapped[int] = _id()
    nickname: Mapped[str] = mapped_column(Text)
    grade: Mapped[int | None] = mapped_column(SmallInteger)  # 학년
    # 팀 시연용 날짜 건너뛰기: 서버의 '오늘' = 실제 날짜 + day_offset일
    day_offset: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    # 로그인이 생기기 전에 만든 시험용 학생은 보호자가 없습니다.
    guardian_id: Mapped[int | None] = mapped_column(ForeignKey("guardian.id", ondelete="CASCADE"), index=True)
    teacher: Mapped[str] = mapped_column(String(20), server_default="boy")  # 고른 선생님 모습
    pin_hash: Mapped[str | None] = mapped_column(Text)  # 아이 비밀번호 4자리의 해시
    pet_animal: Mapped[str | None] = mapped_column(String(20))
    pet_name: Mapped[str | None] = mapped_column(String(8))
    welcomed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # 첫 안내를 본 시각
    practice_done_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # 튜토리얼을 마치거나 건너뜀
    created_at: Mapped[datetime] = _created_at()


class TeachingSession(Base):
    """학생 한 명이 차시 하나를 가르친 기록 (1차시 = 1판서)"""

    __tablename__ = "teaching_session"
    __table_args__ = (UniqueConstraint("student_id", "lesson_id"),)

    id: Mapped[int] = _id()
    student_id: Mapped[int] = mapped_column(
        ForeignKey("student.id", ondelete="CASCADE"), index=True
    )
    lesson_id: Mapped[str] = mapped_column(ForeignKey("lesson.id"), index=True)
    status: Mapped[SessionStatus] = mapped_column(
        enum_type(SessionStatus, "session_status"), server_default=SessionStatus.TEACHING.value
    )
    started_at: Mapped[datetime] = _created_at()
    # 수업이 끝난 시각. 쪽지시험 날짜(1일·7일·30일 뒤)의 기준
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class BoardSnapshot(Base):
    """판서 저장본. 저장할 때마다 version을 하나씩 올려 새 줄로 쌓습니다."""

    __tablename__ = "board_snapshot"
    __table_args__ = (UniqueConstraint("session_id", "version"),)

    id: Mapped[int] = _id()
    session_id: Mapped[int] = mapped_column(
        ForeignKey("teaching_session.id", ondelete="CASCADE"), index=True
    )
    version: Mapped[int] = mapped_column(Integer)
    data: Mapped[dict] = mapped_column(JSONB)  # 카드, 상자, 선(선 위의 말), 카드 메모
    created_at: Mapped[datetime] = _created_at()


class Explanation(Base):
    """아이의 설명. 문장 전체를 통째로 저장하고, 음성 파일은 저장하지 않습니다."""

    __tablename__ = "explanation"

    id: Mapped[int] = _id()
    session_id: Mapped[int] = mapped_column(
        ForeignKey("teaching_session.id", ondelete="CASCADE"), index=True
    )
    # 다시 설명일 때 어느 문항에 대한 설명인지
    quiz_item_id: Mapped[int | None] = mapped_column(
        ForeignKey("quiz_item.id", ondelete="CASCADE"), index=True
    )
    purpose: Mapped[ExplanationPurpose] = mapped_column(
        enum_type(ExplanationPurpose, "explanation_purpose")
    )
    input_type: Mapped[InputType] = mapped_column(enum_type(InputType, "input_type"))
    raw_text: Mapped[str | None] = mapped_column(Text)  # STT 원문 (음성일 때)
    corrected_text: Mapped[str | None] = mapped_column(Text)  # 단어 보정 후
    final_text: Mapped[str] = mapped_column(Text)  # 아이가 확인한 최종 문장
    # 수업 중 AI 학생이 판서의 선 하나를 물었을 때(질문받기), 그 답이면 어느 선인지 (판서의 선 id)
    line_id: Mapped[str | None] = mapped_column(String(50))
    created_at: Mapped[datetime] = _created_at()


class QuizRoundConfig(Base):
    """쪽지시험 회차 규칙. 코드에 박지 않고 여기서 바꿉니다."""

    __tablename__ = "quiz_round_config"

    # 0 = 수업 날 기본 문제, 1~3 = 쪽지시험 (둘 다 자동 채점)
    round_no: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    day_after: Mapped[int] = mapped_column(Integer)  # 수업 며칠 뒤 (0, 1, 7, 30)
    question_count: Mapped[int] = mapped_column(SmallInteger, server_default=text("5"))


class ForgetRule(Base):
    """망각률 (PRD 3-7). 몇 회차인지와 앞에서 건너뛴 회차로 찾습니다. 없으면 잊지 않습니다(0%).

    예: (3, "1", 0.400) = 30일째 시험인데 1일째를 건너뛰었으면 40%를 잊음
    """

    __tablename__ = "forget_rule"

    round_no: Mapped[int] = mapped_column(
        SmallInteger, ForeignKey("quiz_round_config.round_no"), primary_key=True
    )
    # 앞에서 건너뛴 회차를 작은 수부터 쉼표로. 다 봤으면 빈 문자열
    missed_rounds: Mapped[str] = mapped_column(Text, primary_key=True, server_default=text("''"))
    rate: Mapped[Decimal] = mapped_column(Numeric(4, 3))  # 0.300 = 30%


class Quiz(Base):
    """쪽지시험 한 번"""

    __tablename__ = "quiz"
    __table_args__ = (UniqueConstraint("session_id", "round_no"),)

    id: Mapped[int] = _id()
    session_id: Mapped[int] = mapped_column(
        ForeignKey("teaching_session.id", ondelete="CASCADE"), index=True
    )
    round_no: Mapped[int] = mapped_column(ForeignKey("quiz_round_config.round_no"))
    due_date: Mapped[date] = mapped_column(Date)  # 볼 수 있는 날
    status: Mapped[QuizStatus] = mapped_column(
        enum_type(QuizStatus, "quiz_status"), server_default=QuizStatus.SCHEDULED.value
    )
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _created_at()


class LlmCall(Base):
    """LLM 호출 기록. ML 담당의 평가(PRD 8장)에도 씁니다."""

    __tablename__ = "llm_call"

    id: Mapped[int] = _id()
    # 보낸 내용에 아이의 말이 들어 있어서, 수업을 지우면 이 기록도 함께 지웁니다.
    session_id: Mapped[int | None] = mapped_column(
        ForeignKey("teaching_session.id", ondelete="CASCADE"), index=True
    )
    role: Mapped[LlmRole] = mapped_column(enum_type(LlmRole, "llm_role"))
    model: Mapped[str] = mapped_column(Text)
    prompt_version: Mapped[str] = mapped_column(Text)
    request: Mapped[dict] = mapped_column(JSONB)
    response: Mapped[dict | None] = mapped_column(JSONB)
    latency_ms: Mapped[int | None] = mapped_column(Integer)
    status: Mapped[LlmCallStatus] = mapped_column(enum_type(LlmCallStatus, "llm_call_status"))
    retry_count: Mapped[int] = mapped_column(SmallInteger, server_default=text("0"))
    created_at: Mapped[datetime] = _created_at()


class Judgement(Base):
    """문항 하나에 대한 판정 (찾는 LLM의 인용 → 인용 검사 → 규칙으로 상태 결정)"""

    __tablename__ = "judgement"

    id: Mapped[int] = _id()
    quiz_id: Mapped[int] = mapped_column(ForeignKey("quiz.id", ondelete="CASCADE"), index=True)
    question_id: Mapped[str] = mapped_column(ForeignKey("question.id"), index=True)
    # 판정에 쓴 판서 저장본
    board_snapshot_id: Mapped[int | None] = mapped_column(
        ForeignKey("board_snapshot.id", ondelete="SET NULL")
    )
    trigger: Mapped[JudgementTrigger] = mapped_column(
        enum_type(JudgementTrigger, "judgement_trigger")
    )
    state: Mapped[JudgementState] = mapped_column(enum_type(JudgementState, "judgement_state"))
    evidence: Mapped[list] = mapped_column(JSONB, server_default=text("'[]'"))  # 인용한 아이의 말
    quote_verified: Mapped[bool] = mapped_column(Boolean)  # 인용이 실제로 있었는지
    finder_call_id: Mapped[int | None] = mapped_column(
        ForeignKey("llm_call.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = _created_at()


class QuizItem(Base):
    """쪽지시험에 나온 문항 하나 (보통 5개). 망각 여부는 시험을 만들 때 정해 둡니다."""

    __tablename__ = "quiz_item"
    __table_args__ = (
        UniqueConstraint("quiz_id", "position"),
        UniqueConstraint("quiz_id", "question_id"),
        CheckConstraint("position >= 1", name="position_positive"),
    )

    id: Mapped[int] = _id()
    quiz_id: Mapped[int] = mapped_column(ForeignKey("quiz.id", ondelete="CASCADE"), index=True)
    question_id: Mapped[str] = mapped_column(ForeignKey("question.id"))
    position: Mapped[int] = mapped_column(SmallInteger)  # 1~5번
    is_forgotten: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    # 잊었을 때 AI 학생이 쓸 오답
    misconception_id: Mapped[str | None] = mapped_column(ForeignKey("misconception.id"))
    is_followup: Mapped[bool] = mapped_column(
        Boolean, server_default=text("false")
    )  # 다 맞힌 뒤 되묻는 문항
    final_state: Mapped[AnswerState | None] = mapped_column(
        enum_type(AnswerState, "quiz_item_final_state")
    )


class QuizAnswer(Base):
    """AI 학생이 문항을 한 번 푼 기록. attempt_no 0 = 첫 풀이, 1~2 = 다시 풀기"""

    __tablename__ = "quiz_answer"
    __table_args__ = (
        UniqueConstraint("quiz_item_id", "attempt_no"),
        CheckConstraint("attempt_no BETWEEN 0 AND 2", name="attempt_no_range"),
    )

    id: Mapped[int] = _id()
    quiz_item_id: Mapped[int] = mapped_column(
        ForeignKey("quiz_item.id", ondelete="CASCADE"), index=True
    )
    attempt_no: Mapped[int] = mapped_column(SmallInteger)
    judgement_id: Mapped[int | None] = mapped_column(
        ForeignKey("judgement.id", ondelete="SET NULL")
    )
    # 다시 풀기일 때 아이가 한 다시 설명
    explanation_id: Mapped[int | None] = mapped_column(
        ForeignKey("explanation.id", ondelete="SET NULL")
    )
    state: Mapped[AnswerState] = mapped_column(enum_type(AnswerState, "answer_state"))
    ai_answer: Mapped[str] = mapped_column(Text)  # AI 학생의 답
    ai_reason: Mapped[str] = mapped_column(Text)  # AI 학생이 말한 이유
    speaker_call_id: Mapped[int | None] = mapped_column(
        ForeignKey("llm_call.id", ondelete="SET NULL")
    )
    used_fallback: Mapped[bool] = mapped_column(
        Boolean, server_default=text("false")
    )  # 고정 문장으로 대신했는지
    # child_mark, mark_correct: 아이가 기본 문제를 채점하던 때의 기록. 지금은 쓰지 않음 (새 풀이는 비어 있음)
    child_mark: Mapped[ChildMark | None] = mapped_column(enum_type(ChildMark, "child_mark"))
    mark_correct: Mapped[bool | None] = mapped_column(Boolean)  # 아이 채점이 맞았는지
    revealed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # 정답 공개
    created_at: Mapped[datetime] = _created_at()


class HintUse(Base):
    """힌트를 본 기록. hint_no 1 = 판서 다시 보기, 2 = 개념 설명"""

    __tablename__ = "hint_use"
    __table_args__ = (CheckConstraint("hint_no BETWEEN 1 AND 3", name="hint_no_range"),)

    id: Mapped[int] = _id()
    quiz_item_id: Mapped[int] = mapped_column(
        ForeignKey("quiz_item.id", ondelete="CASCADE"), index=True
    )
    hint_no: Mapped[int] = mapped_column(SmallInteger)
    shown_text: Mapped[str] = mapped_column(Text)  # 실제로 보여 준 문장
    created_at: Mapped[datetime] = _created_at()
