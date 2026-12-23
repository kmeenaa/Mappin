"""쪽지시험 문항 고르기와 망각(잊음) 고르기. DB 없이 동작해서 따로 테스트할 수 있습니다."""

import random
from collections.abc import Collection, Iterable, Mapping
from decimal import Decimal

from app.models.enums import JudgementState

# AI 학생의 답이 이미 틀리는 상태 (헷갈림은 답은 맞히므로 빠짐)
ALREADY_WRONG = (JudgementState.WRONG, JudgementState.UNKNOWN)


def pick_questions(
    states: Mapping[str, JudgementState],
    *,
    count: int,
    used_before: Collection[str],
    rng: random.Random,
    may_repeat: Collection[str] = (),
) -> list[str]:
    """판정이 끝난 문항 중 count개를 고릅니다. 돌려주는 순서가 곧 문항 번호 순서입니다.

    - 앞 회차에 나온 문항은 되도록 빼고, 모자랄 때만 다시 씁니다.
      may_repeat에 든 문항(3회차의 '전에 틀린 문제')은 앞에 나왔어도 새 문항처럼 고릅니다.
    - 아이가 가르친 내용(모름이 아닌 문항)에서 최소 1문항을 넣습니다 (계획 T1).
    """
    fresh = sorted(q for q in states if q not in used_before or q in may_repeat)
    reused = sorted(q for q in states if q not in fresh)
    rng.shuffle(fresh)
    rng.shuffle(reused)
    pool = fresh + reused
    chosen = pool[:count]

    taught = [q for q in pool if states[q] != JudgementState.UNKNOWN]
    if chosen and taught and not any(q in taught for q in chosen):
        chosen[-1] = taught[0]
    rng.shuffle(chosen)
    return chosen


def missed_key(missed_rounds: Iterable[int]) -> str:
    """건너뛴 회차 → forget_rule.missed_rounds 값. 예: [2, 1] → "1,2", [] → "" """
    return ",".join(str(r) for r in sorted(set(missed_rounds)))


def forget_count(rate: Decimal | float, total: int, rng: random.Random) -> int:
    """망각률을 total문항 중 틀릴 개수로 바꿉니다 (PRD 3-7).

    나누어떨어지지 않으면 위아래 개수를 소수 부분만큼의 확률로 고릅니다.
    예: 30% × 5문항 = 1.5개 → 1개와 2개를 절반씩, 10% × 5문항 = 0.5개 → 0개와 1개를 절반씩
    """
    expected = Decimal(str(rate)) * total
    base = int(expected)  # 내림 (음수는 없음)
    fraction = expected - base
    return base + (1 if fraction and rng.random() < float(fraction) else 0)


def pick_forgotten(
    states: Mapping[str, JudgementState],
    can_forget: Collection[str],
    *,
    target: int,
    rng: random.Random,
) -> set[str]:
    """일부러 틀릴(잊을) 문항을 고릅니다 (PRD 3-7).

    - 아는 것이 부족해 이미 틀리는 문항(모름·틀림)을 먼저 개수에 넣고, 모자란 만큼만 잊게 합니다.
    - 맞음인 문항 중에서만 고르고, 틀린 답으로 쓸 흔한 오개념이 있는 문항(can_forget)만 됩니다.
    """
    already = sum(1 for s in states.values() if s in ALREADY_WRONG)
    need = max(0, target - already)
    pool = sorted(q for q in can_forget if states.get(q) == JudgementState.CORRECT)
    rng.shuffle(pool)
    return set(pool[:need])
