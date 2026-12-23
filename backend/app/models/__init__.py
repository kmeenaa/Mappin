"""모든 테이블 모델을 한곳에서 불러옵니다. Alembic이 여기서 테이블 목록을 찾습니다."""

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
    "BoardSnapshot",
    "Explanation",
    "FixedLine",
    "HintUse",
    "Judgement",
    "Keyword",
    "Lesson",
    "LlmCall",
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
