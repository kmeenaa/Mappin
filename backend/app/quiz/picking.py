"""쪽지시험 문항 고르기와 망각(잊음) 고르기. DB 없이 동작해서 따로 테스트할 수 있습니다."""

import random
from collections.abc import Collection, Mapping
from decimal import ROUND_HALF_UP, Decimal

from app.models.enums import JudgementState


def pick_questions(
    states: Mapping[str, JudgementState],
    *,
    count: int,
    used_before: Collection[str],
    rng: random.Random,
) -> list[str]:
    """판정이 끝난 문항 중 count개를 고릅니다. 돌려주는 순서가 곧 문항 번호 순서입니다.

    - 앞 회차에 나온 문항은 되도록 빼고, 모자랄 때만 다시 씁니다.
    - 아이가 가르친 내용(모름이 아닌 문항)에서 최소 1문항을 넣습니다 (계획 T1).
    """
    fresh = sorted(q for q in states if q not in used_before)
    reused = sorted(q for q in states if q in used_before)
    rng.shuffle(fresh)
    rng.shuffle(reused)
    pool = fresh + reused
    chosen = pool[:count]

    taught = [q for q in pool if states[q] != JudgementState.UNKNOWN]
    if chosen and taught and not any(q in taught for q in chosen):
        chosen[-1] = taught[0]
    rng.shuffle(chosen)
    return chosen


def forget_count(rate: Decimal | float, total: int) -> int:
    """망각률(예: 0.3)을 5문항 중 잊을 문항 수로 바꿉니다. 반올림."""
    return int((Decimal(str(rate)) * total).quantize(Decimal(1), rounding=ROUND_HALF_UP))


def pick_forgotten(
    correct_with_misconception: list[str], *, count: int, rng: random.Random
) -> set[str]:
    """맞음인 문항 중에서만 잊을 문항을 고릅니다. 틀린 답으로 쓸 흔한 오개념이 있는 문항만 됩니다."""
    pool = sorted(correct_with_misconception)
    rng.shuffle(pool)
    return set(pool[:count])
