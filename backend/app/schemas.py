"""API가 주고받는 JSON의 모양. 약속 문서(판서 JSON · API 목록)와 같아야 합니다.

FastAPI가 이 모양으로 요청을 검사하고, /docs 화면에도 그대로 보여 줍니다.
"""

from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer, model_validator

from app.clock import KST
from app.models.enums import (
    AnswerState,
    ChildMark,
    InputType,
    JudgementState,
    QuestionType,
    QuizStatus,
    SessionStatus,
)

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


# ── 쪽지시험 ──────────────────────────────────────────


class Evidence(BaseModel):
    kind: Literal["relation", "reason", "wrong"] = Field(
        description="relation 관계를 말한 부분, reason 이유를 말한 부분, wrong 정답과 반대되는 말"
    )
    source: Literal["board", "speech"] = Field(description="board 판서, speech 설명")
    text: str


class MarkIn(BaseModel):
    mark: ChildMark = Field(description="O: AI 학생의 답이 맞다, X: 틀리다")


class MarkResult(BaseModel):
    """채점 뒤 공개하는 내용."""

    attempt_no: int = Field(description="0 첫 풀이, 1~2 다시 풀기")
    mark: ChildMark
    ai_correct: bool = Field(description="AI 학생의 답이 정답과 같은지")
    mark_correct: bool = Field(description="아이의 채점이 맞았는지")
    state: AnswerState
    evidence: list[Evidence] = Field(description="판정의 근거가 된 아이의 말")
    ai_line: str | None = Field(description="공개 뒤 AI 학생이 하는 고정 문장. 예: 잊음")
    can_re_explain: bool
    re_explains_left: int
    correct_answer: str | None = Field(
        description="AI 학생이 정답을 말했거나, 다시 설명을 다 쓰거나, 시험이 끝나면 공개"
    )
    answer_reason: str | None = Field(description="맞음이 되었거나, 다시 설명을 다 쓰거나, 시험이 끝나면 공개")


class QuizItemOut(BaseModel):
    item_id: int
    position: int
    prompt: str
    qtype: QuestionType
    choices: dict[str, str] | None
    attempt_no: int
    ai_answer: str
    ai_reason: str
    result: MarkResult | None = Field(description="이 풀이를 채점했으면 공개 내용, 아니면 null")
    hint: str | None = Field(description="이 문항에서 본 힌트")


class FollowupOut(BaseModel):
    item_id: int
    position: int
    line: str = Field(description="AI 학생이 되묻는 말")
    answered: bool


class QuizOut(BaseModel):
    quiz_id: int
    session_id: int
    lesson_id: str
    round_no: int
    due_date: date
    status: QuizStatus
    hints_left: int
    items: list[QuizItemOut]
    followup: FollowupOut | None


class HintOut(BaseModel):
    hint_no: int
    text: str
    hints_left: int


class QuizResultItem(BaseModel):
    item_id: int
    position: int
    prompt: str
    first_state: AnswerState
    final_state: AnswerState
    re_explains: int
    mark_correct: bool | None
    correct_answer: str
    answer_reason: str


class QuizFinished(BaseModel):
    quiz_id: int
    status: QuizStatus
    items: list[QuizResultItem]
    all_correct_first_try: bool
    followup: FollowupOut | None = Field(description="처음부터 다 맞혔을 때 AI 학생이 되묻는 문항")
    next_quiz: QuizScheduled | None = Field(description="예약된 다음 회차 쪽지시험")


class FollowupAnswered(BaseModel):
    explanation_id: int
    state: JudgementState | None = Field(description="아이의 답을 판정한 결과. 판정에 실패하면 null")
