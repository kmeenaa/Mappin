"""고정 문장의 {자리}에 단어를 넣고, 뒤에 붙은 조사를 받침에 맞게 고칩니다.

예) fill("{단어}와 이어진 선을 볼래?", 단어="뱀")      → "뱀과 이어진 선을 볼래?"
    fill("“{카드1}”과 “{카드2}”를", 카드1="벼", 카드2="개구리") → "“벼”와 “개구리”를"
"""

import re

# (받침 없을 때, 받침 있을 때)
_PAIRS = {
    "와": ("와", "과"), "과": ("와", "과"),
    "는": ("는", "은"), "은": ("는", "은"),
    "가": ("가", "이"), "이": ("가", "이"),
    "를": ("를", "을"), "을": ("를", "을"),
    "로": ("로", "으로"), "으로": ("로", "으로"),
}
_SLOT = re.compile(r"\{([^{}]+)\}([”\"'’]?)(?:(으로|와|과|는|은|가|이|를|을|로)(?![가-힣]))?")
# 숫자를 읽었을 때 받침이 있는지: 0(영) 1(일) 3(삼) 6(육) 7(칠) 8(팔)
_DIGIT_BATCHIM = {"0": True, "1": True, "3": True, "6": True, "7": True, "8": True}
_DIGIT_RIEUL = {"1", "7", "8"}


def _batchim(word: str) -> tuple[bool, bool]:
    """(받침이 있는지, 그 받침이 ㄹ인지)"""
    last = word.rstrip()[-1:] if word.strip() else ""
    if "가" <= last <= "힣":
        final = (ord(last) - 0xAC00) % 28
        return final != 0, final == 8
    if last.isdigit():
        return _DIGIT_BATCHIM.get(last, False), last in _DIGIT_RIEUL
    return False, False


def josa(word: str, particle: str) -> str:
    has, rieul = _batchim(word)
    plain, with_batchim = _PAIRS[particle]
    if plain == "로":
        return "로" if (not has or rieul) else "으로"
    return with_batchim if has else plain


def fill(template: str, **values: str) -> str:
    def replace(m: re.Match) -> str:
        key, quote, particle = m.group(1), m.group(2), m.group(3)
        if key not in values:
            return m.group(0)
        word = str(values[key])
        return word + quote + (josa(word, particle) if particle else "")

    return _SLOT.sub(replace, template)
