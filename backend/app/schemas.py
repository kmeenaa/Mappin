"""API가 주고받는 JSON의 모양. 약속 문서(판서 JSON · API 목록)와 같아야 합니다.

FastAPI가 이 모양으로 요청을 검사하고, /docs 화면에도 그대로 보여 줍니다.
"""

from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    PlainSerializer,
    StringConstraints,
    computed_field,
    model_validator,
)

from app.clock import KST
from app.quiz.rounds import QuizKind, quiz_kind
from app.models.enums import (
    AnswerState,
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


# ── 보호자 계정 ────────────────────────────────────────

Email = Annotated[
    str,
    StringConstraints(strip_whitespace=True, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$"),
    AfterValidator(str.lower),
]


class EmailCheckIn(BaseModel):
    email: Email


class EmailCheckOut(BaseModel):
    available: bool


class ConsentSelections(BaseModel):
    terms: bool
    child_data: bool
    voice: bool
    research: bool
    friends_visibility: bool


class SignupIn(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=20)]
    email: Email
    password: str = Field(min_length=8, max_length=200)
    consents: ConsentSelections
    consent_version: str = Field(min_length=1, max_length=50, description="화면에 보여 준 동의서의 버전")


class LoginIn(BaseModel):
    email: Email
    password: str = Field(max_length=200)


class PasswordIn(BaseModel):
    password: str = Field(max_length=200)


class TokenOut(BaseModel):
    token: str = Field(description="다음 요청부터 Authorization: Bearer <token>으로 보냅니다")
    expires_at: KstDatetime


class CheckResult(BaseModel):
    ok: bool


class ConsentState(BaseModel):
    agreed: bool
    version: str
    at: KstDatetime


class ConsentIn(BaseModel):
    agreed: bool
    version: str = Field(min_length=1, max_length=50)


# ── 아이 프로필 ────────────────────────────────────────

Nickname = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=8)]
# 선생님 모습과 동물의 목록은 화면(lib/teachers.ts, content/students.ts)에 있어서 여기서는 형식만 봅니다.
LookId = Annotated[str, StringConstraints(pattern=r"^[a-z0-9-]{1,20}$")]


class PetName(BaseModel):
    name: Nickname


class Pet(PetName):
    animal: LookId


class ChildCreate(BaseModel):
    nickname: Nickname
    teacher: LookId
    grade: Literal[5] = 5


class ChildUpdate(BaseModel):
    nickname: Nickname


class ChildOut(BaseModel):
    id: int
    nickname: str
    grade: int
    teacher: str
    pet: Pet | None = Field(description="아이가 가르치는 AI 학생. 아직 고르지 않았으면 null")
    has_pin: bool
    welcomed_at: KstDatetime | None
    practice_done_at: KstDatetime | None
    voice_allowed: bool
    friends_allowed: bool


class PinIn(BaseModel):
    pin: str = Field(pattern=r"^[0-9]{4}$")


class ConnectCodeOut(BaseModel):
    code: str
    expires_at: KstDatetime


class ConnectIn(BaseModel):
    code: str = Field(pattern=r"^[0-9]{6}$")


class ConnectOut(TokenOut):
    child: ChildOut


class DevCharacters(BaseModel):
    """보낸 칸만 바꿉니다. pet을 null로 보내면 아직 고르지 않은 상태로 돌아갑니다."""

    teacher: LookId | None = None
    pet: Pet | None = None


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

    @computed_field(description="basic: 수업 날 기본 문제, quiz: 쪽지시험 (둘 다 채점된 채로 나감)")
    @property
    def kind(self) -> QuizKind:
        return quiz_kind(self.round_no)


class HomeOut(BaseModel):
    student: StudentOut
    today: date
    lessons: list[HomeLesson]
    due_quizzes: list[HomeQuiz] = Field(description="오늘 볼 수 있는 쪽지시험 (놓친 것 포함)")


class PostponeIn(BaseModel):
    due_date: date = Field(description="새로 볼 날. 오늘 이후이고 다음 회차 날짜보다 앞이어야 합니다")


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


class SttCorrectIn(BaseModel):
    text: str = Field(min_length=1, max_length=2000, description="음성 인식이 들은 그대로")
    words: list[Annotated[str, Field(max_length=50)]] = Field(
        max_length=300,
        description="아이가 판서에 쓴 카드 글자와 상자 이름. 이 안에 있는 핵심 단어로만 바꿉니다.",
        examples=[["혈액", "혈관", "심장"]],
    )


class SttChange(BaseModel):
    heard: str = Field(description="잘못 들린 말")
    word: str = Field(description="바꾼 핵심 단어")
    start: int = Field(description="고친 글(text)에서 바꾼 단어가 시작하는 자리 (0부터)")
    end: int = Field(description="끝나는 자리 (이 자리는 포함하지 않음). text[start:end] == word")


class SttOut(BaseModel):
    raw_text: str = Field(description="음성 인식이 들은 그대로. 설명을 저장할 때 raw_text로 보냅니다.")
    text: str = Field(description="잘못 들린 핵심 단어를 고친 글. 아이에게 보여 주고, 저장할 때 corrected_text로 보냅니다.")
    changes: list[SttChange] = Field(description="바꾼 곳 (stt-correct와 같은 모양)")


class SttCorrectOut(BaseModel):
    text: str = Field(description="핵심 단어를 고친 글. 아이에게 보여 주고 확인받습니다.")
    changes: list[SttChange] = Field(description="바꾼 곳. 화면에서 밑줄 등으로 표시하면 아이가 잘못 고친 걸 알아챌 수 있습니다.")


# ── 판서 ──────────────────────────────────────────────


class Card(BaseModel):
    id: str = Field(min_length=1, max_length=50)
    text: str = Field(max_length=50)
    memo: str | None = Field(default=None, max_length=300)
    x: float
    y: float
    placed: bool = Field(
        default=True,
        description="칠판에 놓았는지. 노트와 서랍의 카드는 false로 보냅니다. 수업 준비 바는 둘 다 세지만, AI 학생은 놓은 카드로만 배웁니다",
    )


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
    direction: Literal["forward", "both"] = Field(
        default="forward",
        description="화살표 방향. forward는 from → to, both는 양쪽(↔). 반대 방향이면 from과 to를 바꿔 보냅니다",
    )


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


class KeywordCoverage(BaseModel):
    """수업 준비 바. 빠진 단어는 알려 주지 않습니다. 개수도 바의 길이를 정하는 데만 쓰고 아이에게 보여 주지 않습니다."""

    filled: int = Field(description="카드(노트와 서랍 포함), 상자 이름, 선 위의 말, 메모에 쓴 핵심 단어 수")
    total: int = Field(description="이 차시의 핵심 단어 수")
    needed: int = Field(description="설명으로 넘어가려면 채워야 하는 수 (90%, 소수점 버림)")
    left: int = Field(description="더 채워야 하는 수. 0이면 넘어갈 수 있음")
    passed: bool = Field(description="설명으로 넘어갈 수 있는지")
    counted_ids: list[str] = Field(description="핵심 단어로 인정된 카드·상자·선 id. 팀용 보기에서만 씁니다")


class BoardSaved(BaseModel):
    version: int
    changed: bool = Field(description="false면 이전 판서와 같아서 새 버전을 만들지 않았습니다")
    coverage: KeywordCoverage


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


class LessonExplanationIn(ExplanationCreate):
    """수업 중 설명. 질문받기 답이면 어느 선에 대한 답인지 line_id도 보냅니다."""

    line_id: str | None = Field(
        default=None,
        max_length=50,
        description="AI 학생이 물은 판서의 선 id (질문받기 답일 때만). 기록용이며 판정에는 쓰지 않습니다.",
        examples=["line-3"],
    )


class ExplanationOut(_Out):
    id: int
    input_type: InputType
    raw_text: str | None
    corrected_text: str | None
    final_text: str
    line_id: str | None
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
    coverage: KeywordCoverage = Field(description="마지막 판서의 핵심 단어 채움")


class QuizScheduled(_Out):
    id: int
    round_no: int = Field(description="0 수업 날 기본 문제, 1~3 쪽지시험")
    due_date: date
    status: QuizStatus

    @computed_field(description="basic: 수업 날 기본 문제, quiz: 쪽지시험 (둘 다 채점된 채로 나감)")
    @property
    def kind(self) -> QuizKind:
        return quiz_kind(self.round_no)


class SessionFinished(BaseModel):
    session: SessionOut
    basic_quiz: QuizScheduled | None = Field(
        description="바로 풀 기본 문제. POST /quizzes/{id}/start로 시작합니다. 이 기능 전에 끝난 수업은 null"
    )
    quiz: QuizScheduled = Field(description="예약된 1일차 쪽지시험")


# ── 쪽지시험 ──────────────────────────────────────────


class Evidence(BaseModel):
    kind: Literal["relation", "reason", "wrong"] = Field(
        description="relation 관계를 말한 부분, reason 이유를 말한 부분, wrong 정답과 반대되는 말"
    )
    source: Literal["board", "speech"] = Field(description="board 판서, speech 설명")
    text: str


class MarkResult(BaseModel):
    """시스템의 채점 결과. 기본 문제도 쪽지시험도 처음부터 공개합니다."""

    attempt_no: int = Field(description="0 첫 풀이, 1~2 다시 풀기")
    ai_correct: bool = Field(description="AI 학생의 답이 정답과 같은지")
    state: AnswerState
    evidence: list[Evidence] = Field(
        description="판정의 근거가 된 아이의 말. 맞음이거나, 다시 설명이 끝났거나(다 씀), 시험이 끝나면 공개. 그 전에는 빈 목록"
    )
    ai_line: str | None = Field(description="공개 뒤 AI 학생이 하는 고정 문장. 예: 잊음")
    can_re_explain: bool = Field(description="맞음이 아니면(모름·헷갈림·틀림·잊음) 다시 설명할 수 있음")
    re_explains_left: int
    correct_answer: str | None = Field(
        description="AI 학생이 정답을 말했거나, 다시 설명이 끝났거나(맞음이 되었거나 다 씀), 시험이 끝나면 공개"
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
    result: MarkResult = Field(description="마지막 풀이의 채점 결과")
    hints: list["HintShown"] = Field(description="이 문항에서 본 힌트 (단계 순서)")
    can_hint: bool = Field(description="지금 다음 단계 힌트를 열 수 있는지 (다시 설명할 문항에서만)")
    hint_steps: int = Field(description="이 문항의 힌트 단계 수. 1 = 판서 다시 보기만, 2 = 개념 설명까지")


class FollowupOut(BaseModel):
    item_id: int
    position: int
    line: str = Field(description="AI 학생이 되묻는 말")
    answered: bool
    hints: list["HintShown"] = Field(description="되묻기에 답하며 본 힌트 (단계 순서)")
    can_hint: bool = Field(description="지금 다음 단계 힌트를 열 수 있는지 (답하기 전에만)")
    hint_steps: int = Field(description="1 = 판서 다시 보기만, 2 = 개념 설명까지")


class QuizOut(BaseModel):
    quiz_id: int
    session_id: int
    lesson_id: str
    round_no: int
    due_date: date
    status: QuizStatus
    items: list[QuizItemOut]
    followup: FollowupOut | None

    @computed_field(description="basic: 수업 날 기본 문제, quiz: 쪽지시험 (둘 다 채점된 채로 나감)")
    @property
    def kind(self) -> QuizKind:
        return quiz_kind(self.round_no)


class HintIn(BaseModel):
    step: Literal[1, 2] = Field(description="1 판서 다시 보기, 2 개념 설명 (1을 본 뒤에 열림)")


class HintShown(BaseModel):
    step: int = Field(description="1 판서 다시 보기, 2 개념 설명")
    text: str


class HintOut(HintShown):
    hints_left: int = Field(description="이 문항에서 아직 열지 않은 힌트 단계 수")


class QuizResultItem(BaseModel):
    item_id: int
    position: int
    prompt: str
    first_state: AnswerState
    final_state: AnswerState
    re_explains: int
    correct_answer: str
    answer_reason: str


class QuizFinished(BaseModel):
    quiz_id: int
    status: QuizStatus
    items: list[QuizResultItem]
    all_correct_first_try: bool
    passed: bool = Field(
        description="통과(PRD 3-7): 맞음이 아닌 문항을 모두 다시 설명해 맞음이 되었거나 2번을 다 씀. "
        "다 맞은 날은 되묻기에 답해야 통과"
    )
    followup: FollowupOut | None = Field(description="처음부터 다 맞혔을 때 AI 학생이 되묻는 문항")
    next_quiz: QuizScheduled | None = Field(description="예약된 다음 회차 쪽지시험")


class FollowupAnswered(BaseModel):
    """되묻기 답은 판정하지 않고 기록만 합니다 (PRD 3-7)."""

    explanation_id: int
