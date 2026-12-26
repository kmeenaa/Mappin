"""정해진 값만 들어갈 수 있는 칸(상태, 종류 등)의 선택지.

DB에는 영어 값(예: "correct")이 저장되고, 화면에 보일 한국어는 프론트나 말하는 LLM이 정합니다.
"""

from enum import StrEnum

import sqlalchemy as sa


class QuestionType(StrEnum):
    MULTIPLE_CHOICE = "multiple_choice"  # 객관식
    SHORT_ANSWER = "short_answer"  # 단답형
    OX = "ox"  # OX


class QuestionPurpose(StrEnum):
    QUIZ = "quiz"  # 쪽지시험 (AI 학생이 풂)
    BASIC = "basic"  # 기본 문제 (수업 당일 아이가 직접 풂, 쪽지시험에는 안 나옴)


class ConsentItem(StrEnum):
    """보호자 동의 항목 (docs/screens.md A3)"""

    TERMS = "terms"  # 서비스 이용약관 (필수)
    CHILD_DATA = "child_data"  # 아이 개인정보 수집과 이용 (필수)
    VOICE = "voice"  # 아이 음성 처리
    RESEARCH = "research"  # 시범 운영 연구 참여
    FRIENDS_VISIBILITY = "friends_visibility"  # 친구에게 별명 등 보이기


class Speaker(StrEnum):
    GUIDE = "guide"  # 안내자
    STUDENT = "student"  # AI 학생


class SessionStatus(StrEnum):
    TEACHING = "teaching"  # 수업 중
    DONE = "done"  # 수업 끝


class ExplanationPurpose(StrEnum):
    LESSON = "lesson"  # 수업 중 설명
    RE_EXPLAIN = "re_explain"  # 쪽지시험에서 틀린 문항 다시 설명
    FOLLOWUP = "followup"  # 다 맞힌 뒤 AI 학생이 되물은 질문에 답함


class InputType(StrEnum):
    TEXT = "text"
    VOICE = "voice"


class QuizStatus(StrEnum):
    SCHEDULED = "scheduled"  # 아직 볼 날이 아니거나 시작 전
    IN_PROGRESS = "in_progress"
    DONE = "done"
    SKIPPED = "skipped"  # 아이가 건너뛰었거나, 안 본 채로 다음 회차를 시작함 (PRD 3-7 놓친 쪽지시험)


class JudgementTrigger(StrEnum):
    PRE_JUDGE = "pre_judge"  # 쪽지시험 시작 때 전체 문항 미리 판정
    RE_EXPLAIN = "re_explain"  # 다시 설명 후 다시 풀기
    FOLLOWUP = "followup"


class JudgementState(StrEnum):
    """LLM 판정 결과. '잊음'은 판정이 아니라 망각 규칙이 정하므로 여기 없습니다."""

    CORRECT = "correct"  # 맞음
    CONFUSED = "confused"  # 헷갈림 (관계만 있고 이유 없음)
    UNKNOWN = "unknown"  # 모름
    WRONG = "wrong"  # 틀림


class AnswerState(StrEnum):
    """AI 학생이 실제로 보인 상태. 판정 상태 + 잊음."""

    CORRECT = "correct"
    CONFUSED = "confused"
    UNKNOWN = "unknown"
    WRONG = "wrong"
    FORGOTTEN = "forgotten"  # 잊음


class ChildMark(StrEnum):
    O = "O"
    X = "X"


class LlmRole(StrEnum):
    FINDER = "finder"  # 아이의 말에서 근거를 인용하는 LLM
    SPEAKER = "speaker"  # AI 학생 대사를 만드는 LLM


class LlmCallStatus(StrEnum):
    OK = "ok"
    TIMEOUT = "timeout"
    ERROR = "error"


def enum_type(enum_cls: type[StrEnum], name: str) -> sa.Enum:
    """StrEnum을 DB의 VARCHAR + CHECK 제약으로 저장합니다.

    PostgreSQL 전용 ENUM 타입보다 나중에 값을 추가하기 쉽습니다.
    """
    return sa.Enum(
        enum_cls,
        name=name,
        native_enum=False,
        create_constraint=True,
        length=20,
        values_callable=lambda e: [m.value for m in e],
        validate_strings=True,
    )
