"""아이 비밀번호와 학생 이름 규칙. 화면의 lib/rules/pinRules.ts, signupValidation.ts와 같아야 합니다."""

import re

_BLOCKED_NAMES = [r"\d{2,4}-?\d{3,4}-?\d{4}", "바보", "멍청", "죽어", "병신"]  # 임시 목록. 실제 필터는 팀이 정합니다


def is_weak_pin(pin: str) -> bool:
    """1111처럼 같은 숫자 4개, 1234·4321처럼 이어진 숫자"""
    steps = {int(b) - int(a) for a, b in zip(pin, pin[1:])}
    return steps in ({0}, {1}, {-1})


def is_allowed_name(name: str) -> bool:
    return not any(re.search(pattern, name) for pattern in _BLOCKED_NAMES)
