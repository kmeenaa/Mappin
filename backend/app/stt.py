"""음성 인식(STT) 결과에서 잘못 들린 핵심 단어를 고칩니다.

시트 2의 '잘못 들릴 수 있는 말'을 그 차시의 핵심 단어로 바꿉니다.
예) C4에서 "혀랙이 현관을 타고 가" → "혈액이 혈관을 타고 가"

규칙
- 낱말 하나 전체가 잘못 들린 말이거나, 그 뒤에 조사·'-하다' 꼴만 붙은 경우에만 바꿉니다.
  "현관을"은 바꾸지만 "현관문"은 바꾸지 않습니다.
- 바꾼 단어에 맞게 조사도 고칩니다 (받침에 따라 이/가, 을/를, 으로/로 …).
- 늘 쓰는 말과 겹치는 한 글자 말(내, 뒤, 커 …)은 바꾸지 않습니다. "그 뒤에"가 "그 위에"가 되면 뜻이 바뀌기 때문입니다.
- 그 차시의 핵심 단어나 다른 표현과 같은 말, 두 단어에 함께 적힌 말도 바꾸지 않습니다.
- 아이가 판서에 카드나 상자 이름으로 쓴 핵심 단어로만 바꿉니다. 아이가 쓰지 않은 정답 낱말을
  서버가 대신 채워 넣지 않기 위해서입니다. 예) 판서에 '혈관'이 없으면 "현관"은 그대로 둡니다.
"""

import re
from collections.abc import Iterable
from dataclasses import dataclass

from app.judging.quotes import normalize
from app.korean import josa

# 늘 쓰는 말이라 잘못 들린 말로 보고 바꾸면 안 되는 한 글자 말
EVERYDAY_WORDS = frozenset("내 네 제 저 뒤 귀 배 밤 감 강 칸 고 커 임 잎 위 코 이 그 해 게 다 더 또 왜 잘 안 못 큰 말 물 불 손 발 눈".split())

# 낱말 뒤에 붙을 수 있는 말 (긴 것부터). 최대 두 개까지 이어 붙습니다. 예) "에서" + "는"
_TAILS = sorted(
    """이에요 이예요 이라서 이라고 에서는 에서도 에게서 으로는 으로도 이랑은 이랑도
    에서 에게 한테 으로 이랑 하고 까지 부터 처럼 보다 이야 이고 이나 이지 이라 라서 예요 에는 에도 만큼
    해서 해요 하는 하면 하지 했어 했다 한다 하다 되는 됐어 된다 시켜
    이 가 은 는 을 를 에 의 와 과 로 도 만 랑 야 나 해 한 할 돼 된""".split(),
    key=len,
    reverse=True,
)
_TAIL = "(?:" + "|".join(_TAILS) + ")"
# 받침에 따라 바뀌는 조사: (받침 없을 때, 받침 있을 때)
_PAIRED = {
    "이": "가", "가": "가", "은": "는", "는": "는", "을": "를", "를": "를", "과": "와", "와": "와",
    "으로": "로", "로": "로", "이야": "야", "야": "야", "이랑": "랑", "랑": "랑",
    "이에요": "예요", "예요": "예요", "이라서": "라서", "라서": "라서", "이나": "나", "나": "나",
}
_PAIR_PLAIN_TO_BATCHIM = {"가": "이", "는": "은", "를": "을", "와": "과", "로": "으로",
                          "야": "이야", "랑": "이랑", "예요": "이에요", "라서": "이라서", "나": "이나"}


@dataclass(frozen=True)
class Change:
    heard: str  # 들린 그대로 (조사 빼고)
    word: str  # 바꾼 핵심 단어
    start: int  # 고친 글에서 바꾼 단어가 시작하는 자리
    end: int


@dataclass(frozen=True)
class KeywordForms:
    word: str
    aliases: tuple[str, ...] = ()
    sound_alikes: tuple[str, ...] = ()


def _nospace(text: str) -> str:
    return re.sub(r"\s+", "", text)


def usable_sound_alikes(keywords: list[KeywordForms]) -> tuple[dict[str, str], list[str]]:
    """{잘못 들린 말(띄어쓰기 없이): 핵심 단어}와, 쓰지 않는 말에 대한 설명 목록."""
    own = {_nospace(f) for k in keywords for f in (k.word, *k.aliases)}
    found: dict[str, set[str]] = {}
    for k in keywords:
        for alike in k.sound_alikes:
            key = _nospace(alike)
            if key and key != _nospace(k.word):
                found.setdefault(key, set()).add(k.word)
    table, skipped = {}, []
    for key, words in found.items():
        if len(words) > 1:
            skipped.append(f"'{key}'{josa(key, '가')} 여러 단어({', '.join(sorted(words))})에 적혀 있어 어느 쪽으로 바꿀지 알 수 없습니다.")
        elif key in own:
            skipped.append(f"'{key}'{josa(key, '는')} 이 차시의 핵심 단어(다른 표현 포함)와 같아서 바꾸지 않습니다.")
        elif key in EVERYDAY_WORDS:
            skipped.append(f"'{key}'{josa(key, '는')} 늘 쓰는 말이라 바꾸지 않습니다. 바꾸면 다른 문장의 뜻이 달라질 수 있습니다.")
        else:
            table[key] = next(iter(words))
    return table, skipped


def _pattern(alike: str) -> str:
    # 세 글자 이상이면 사이에 띄어쓰기가 있어도 찾습니다. 예) "혀랙 순환", "혀랙순환"
    sep = r"\s?" if len(alike) >= 3 else ""
    return sep.join(re.escape(ch) for ch in alike)


def _fix_particle(word: str, tail: str) -> str:
    for unit in _TAILS:
        if tail.startswith(unit):
            break
    else:
        return tail
    plain = _PAIRED.get(unit)
    if plain is None:
        return tail
    if plain == "로":
        new = josa(word, "로")
    else:
        new = _PAIR_PLAIN_TO_BATCHIM[plain] if josa(word, "이") == "이" else plain
    return new + tail[len(unit):]


def written_keywords(keywords: list[KeywordForms], written: Iterable[str]) -> set[str]:
    """아이가 쓴 글자(카드·상자 이름) 중 핵심 단어나 다른 표현과 같은 것의 표준 단어들.

    판서 채움 세기와 같은 기준입니다. 띄어쓰기와 문장부호 차이는 봐줍니다.
    """
    seen = {normalize(w) for w in written} - {""}
    return {k.word for k in keywords if seen & {normalize(f) for f in (k.word, *k.aliases)}}


def correct(
    text: str, keywords: list[KeywordForms], written: Iterable[str] | None = None
) -> tuple[str, list[Change]]:
    """잘못 들린 핵심 단어를 고친 글과, 바꾼 곳 목록을 돌려줍니다.

    written: 아이가 판서에 쓴 카드 글자와 상자 이름. 주면 그 안에 있는 핵심 단어로만 바꿉니다.
    None은 차시의 핵심 단어를 모두 쓴다는 뜻으로, 실험에서만 씁니다.
    """
    table, _ = usable_sound_alikes(keywords)
    if written is not None:
        allowed = written_keywords(keywords, written)
        table = {alike: word for alike, word in table.items() if word in allowed}
    if not table or not text:
        return text, []
    alikes = sorted(table, key=len, reverse=True)
    regex = re.compile(
        r"(?<![가-힣])(?P<alike>" + "|".join(_pattern(a) for a in alikes) + r")"
        r"(?P<tail>" + _TAIL + "{0,2})(?![가-힣])"
    )
    out: list[str] = []
    changes: list[Change] = []
    last = 0
    length = 0
    for m in regex.finditer(text):
        heard = m.group("alike")
        word = table[_nospace(heard)]
        before = text[last:m.start()]
        out.append(before)
        length += len(before)
        tail = _fix_particle(word, m.group("tail"))
        changes.append(Change(heard=heard, word=word, start=length, end=length + len(word)))
        out.append(word + tail)
        length += len(word) + len(tail)
        last = m.end()
    out.append(text[last:])
    return "".join(out), changes
