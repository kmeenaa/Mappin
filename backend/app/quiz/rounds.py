"""시험 회차 번호의 뜻.

- 0회차: 수업 날 바로 푸는 기본 문제 3개. 망각과 되묻기가 없습니다.
- 1~3회차: 1일·7일·30일 뒤 쪽지시험.

둘 다 시스템이 채점한 채로 나가고, 아이는 맞음이 아닌 문항을 다시 설명합니다.
"""

from typing import Literal

BASIC_ROUND = 0
FIRST_ROUND = 1
REVISIT_ROUND = 3  # 전에 틀린 문제를 다시 낼 수 있는 회차 (PRD 3-7)

QuizKind = Literal["basic", "quiz"]


def quiz_kind(round_no: int) -> QuizKind:
    return "basic" if is_basic(round_no) else "quiz"


def is_basic(round_no: int) -> bool:
    """수업 날 푸는 기본 문제 회차인지."""
    return round_no == BASIC_ROUND
