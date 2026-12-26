"""모든 테이블 모델을 한곳에서 불러옵니다. Alembic이 여기서 테이블 목록을 찾습니다."""

from app.models.account import AttemptLimit, ConnectCode, Consent, Guardian, LoginSession
from app.models.content import (
    FixedLine,
    Keyword,
    Lesson,
    Misconception,
    Question,
    QuestionRelation,
    Relation,
)
from app.models.usage import (
    BoardSnapshot,
    Explanation,
    HintUse,
    Judgement,
    LlmCall,
    Quiz,
    QuizAnswer,
    QuizItem,
    QuizRoundConfig,
    ForgetRule,
    Student,
    TeachingSession,
)

__all__ = [
    "AttemptLimit",
    "BoardSnapshot",
    "ConnectCode",
    "Consent",
    "Explanation",
    "FixedLine",
    "Guardian",
    "HintUse",
    "Judgement",
    "Keyword",
    "Lesson",
    "LlmCall",
    "LoginSession",
    "Misconception",
    "Question",
    "QuestionRelation",
    "Quiz",
    "QuizAnswer",
    "QuizItem",
    "QuizRoundConfig",
    "ForgetRule",
    "Relation",
    "Student",
    "TeachingSession",
]
