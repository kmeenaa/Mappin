"""시험 회차 번호의 뜻.

- 0회차: 수업 날 바로 푸는 기본 문제 3개. AI 학생이 풀고 아이가 O/X로 채점합니다.
- 1~3회차: 1일·7일·30일 뒤 쪽지시험. 채점된 채로 나가고, 아이는 틀린 문항을 다시 설명합니다.
"""

from typing import Literal

BASIC_ROUND = 0
FIRST_ROUND = 1
REVISIT_ROUND = 3  # 전에 틀린 문제를 다시 낼 수 있는 회차 (PRD 3-7)

QuizKind = Literal["basic", "quiz"]


def quiz_kind(round_no: int) -> QuizKind:
    return "basic" if round_no == BASIC_ROUND else "quiz"


def child_marks(round_no: int) -> bool:
    """아이가 채점하는 회차인지. 기본 문제만 아이가 채점하고, 쪽지시험은 자동으로 채점됩니다."""
    return round_no == BASIC_ROUND
