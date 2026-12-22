"""API가 주고받는 JSON의 모양. 약속 문서(판서 JSON · API 목록)와 같아야 합니다.

FastAPI가 이 모양으로 요청을 검사하고, /docs 화면에도 그대로 보여 줍니다.
"""

from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer, model_validator

from app.clock import KST
from app.models.enums import InputType, QuizStatus, SessionStatus

# 시각은 모두 한국 시간으로 내보냅니다. 예: 2026-12-23T10:00:00+09:00
KstDatetime = Annotated[
    datetime, PlainSerializer(lambda d: d.astimezone(KST).isoformat(), return_type=str)
]


class _Out(BaseModel):
    """DB 모델 객체를 그대로 넣어도 읽을 수 있게 합니다."""

    model_config = ConfigDict(from_attributes=True)


# ── 학생 ──────────────────────────────────────────────


class StudentCreate(BaseModel):
    nickname: str = Field(min_length=1, max_length=20, examples=["민지"])
    grade: int | None = Field(default=None, ge=1, le=6, examples=[5])


class StudentOut(_Out):
    id: int
    nickname: str
    grade: int | None
    today: date = Field(description="이 학생의 서버 기준 오늘 (날짜 건너뛰기 반영)")


class HomeLesson(BaseModel):
    id: str
    unit_name: str
    lesson_no: int
    session_id: int | None
    status: Literal["not_started", "teaching", "done"]


class HomeQuiz(BaseModel):
    quiz_id: int
    session_id: int
    lesson_id: str
    round_no: int
    due_date: date
    status: QuizStatus
    is_overdue: bool = Field(description="볼 날짜가 지났는데 아직 안 본 시험")


class HomeOut(BaseModel):
    student: StudentOut
    today: date
    lessons: list[HomeLesson]
    due_quizzes: list[HomeQuiz] = Field(description="오늘 볼 수 있는 쪽지시험 (놓친 것 포함)")


class SkipDays(BaseModel):
    days: int = Field(default=1, ge=1, le=60)


# ── 차시 ──────────────────────────────────────────────


class LessonOut(_Out):
    """아이에게 보여 줄 차시 내용. 정답·핵심 단어·문항은 넣지 않습니다."""

    id: str
    unit_name: str
    lesson_no: int
    today_question: str
    recall_questions: list[str]


# ── 판서 ──────────────────────────────────────────────


class Card(BaseModel):
    id: str = Field(min_length=1, max_length=50)
    text: str = Field(max_length=50)
    memo: str | None = Field(default=None, max_length=300)
    x: float
    y: float


class Box(BaseModel):
    id: str = Field(min_length=1, max_length=50)
    name: str | None = Field(default=None, max_length=50)
    card_ids: list[str] = Field(default_factory=list)
    x: float
    y: float
    w: float = Field(ge=0)
    h: float = Field(ge=0)


class Line(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str = Field(min_length=1, max_length=50)
    from_: str = Field(alias="from", description="카드 또는 상자의 id")
    to: str = Field(description="카드 또는 상자의 id")
    label: str | None = Field(default=None, max_length=50)


class Board(BaseModel):
    """판서 전체. 저장할 때마다 통째로 보냅니다."""

    cards: list[Card] = Field(default_factory=list, max_length=100)
    boxes: list[Box] = Field(default_factory=list, max_length=30)
    lines: list[Line] = Field(default_factory=list, max_length=200)

    @model_validator(mode="after")
    def _check_ids(self) -> "Board":
        card_ids = [c.id for c in self.cards]
        box_ids = [b.id for b in self.boxes]
        all_ids = card_ids + box_ids
        if len(set(all_ids)) != len(all_ids):
            raise ValueError("카드와 상자의 id가 겹칩니다.")
        line_ids = [ln.id for ln in self.lines]
        if len(set(line_ids)) != len(line_ids):
            raise ValueError("선의 id가 겹칩니다.")
        known_cards, known = set(card_ids), set(all_ids)
        for b in self.boxes:
            missing = [cid for cid in b.card_ids if cid not in known_cards]
            if missing:
                raise ValueError(f"상자 {b.id}에 없는 카드가 들어 있습니다: {missing}")
        for ln in self.lines:
            for end in (ln.from_, ln.to):
                if end not in known:
                    raise ValueError(f"선 {ln.id}이 없는 카드나 상자 {end}를 가리킵니다.")
        return self


class BoardSaved(BaseModel):
    version: int
    changed: bool = Field(description="false면 이전 판서와 같아서 새 버전을 만들지 않았습니다")


class BoardOut(BaseModel):
    version: int
    data: Board
    saved_at: KstDatetime


# ── 설명 ──────────────────────────────────────────────


class ExplanationCreate(BaseModel):
    input_type: InputType
    final_text: str = Field(min_length=1, max_length=2000, description="아이가 확인하고 보낸 글")
    raw_text: str | None = Field(default=None, max_length=2000, description="음성일 때 들린 그대로")
    corrected_text: str | None = Field(
        default=None, max_length=2000, description="음성일 때 핵심 단어를 보정한 글"
    )

    @model_validator(mode="after")
    def _voice_needs_raw(self) -> "ExplanationCreate":
        if self.input_type == InputType.VOICE and not self.raw_text:
            raise ValueError("음성 설명에는 raw_text가 필요합니다.")
        return self


class ExplanationOut(_Out):
    id: int
    input_type: InputType
    raw_text: str | None
    corrected_text: str | None
    final_text: str
    created_at: KstDatetime


# ── 수업 ──────────────────────────────────────────────


class SessionCreate(BaseModel):
    student_id: int
    lesson_id: str = Field(examples=["C1"])


class SessionOut(_Out):
    id: int
    student_id: int
    lesson_id: str
    status: SessionStatus
    started_at: KstDatetime
    finished_at: KstDatetime | None


class SessionDetail(BaseModel):
    """이어 하기: 수업 정보, 마지막 판서, 지금까지의 설명"""

    session: SessionOut
    board: BoardOut | None
    explanations: list[ExplanationOut]


class QuizScheduled(_Out):
    id: int
    round_no: int
    due_date: date
    status: QuizStatus


class SessionFinished(BaseModel):
    session: SessionOut
    quiz: QuizScheduled = Field(description="예약된 1일차 쪽지시험")
