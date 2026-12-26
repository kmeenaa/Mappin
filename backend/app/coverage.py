"""수업 준비 바: 차시의 핵심 단어 중 몇 개를 아이가 썼는지 셉니다 (PRD 3-1, 3-2).

- 카드, 상자 이름, 선 위의 말, 카드 메모를 셉니다. 노트와 서랍에 있는 카드(placed가 false)도 셉니다.
- 표준 단어나 '다른 표현'이 낱말로 들어 있으면 채운 것으로 칩니다. 띄어쓰기, 문장부호, 조사 차이는 봐줍니다
  (예: '펌프작용' = '펌프 작용', '뼈는' = '뼈').
- 낱말의 일부는 세지 않습니다 (예: '위험'은 '위'가 아님). 겹치면 긴 단어 하나만 셉니다
  (예: '팔 안쪽 근육'은 '팔 안쪽 근육'이고 '근육'은 아님).
- '잘못 들릴 수 있는 말'은 세지 않습니다. 다른 낱말일 수 있기 때문입니다 (예: '밤' ≠ '뱀').
- 기준은 핵심 단어의 90%이고 소수점은 버립니다 (9개면 8개). 이만큼 채워야 설명으로 넘어갑니다.
- 아이에게 빠진 단어나 남은 개수를 말하지 않습니다. 교과서를 다시 보고 찾게 하려는 것입니다.
"""

from collections.abc import Iterable, Sequence
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.judging.quotes import normalize, split_words
from app.models import BoardSnapshot, Keyword

REQUIRED_PERCENT = 90

# 낱말 뒤에 붙어도 같은 단어로 보는 조사
_PARTICLES = frozenset(
    "은 는 이 가 을 를 의 에 에는 에도 에서 에서는 에서도 에게 와 과 도 만 로 으로 로는 으로는 "
    "까지 부터 처럼 보다 마다 하고 랑 이랑 이다 이에요 예요".split()
)


@dataclass(frozen=True)
class Coverage:
    filled: int  # 채운 핵심 단어 수
    total: int  # 차시의 핵심 단어 수
    needed: int  # 넘어가려면 채워야 하는 수
    counted_ids: list[str]  # 핵심 단어로 인정된 카드·상자·선 id (팀용 보기에서만 표시)

    @property
    def left(self) -> int:
        return max(0, self.needed - self.filled)

    @property
    def passed(self) -> bool:
        return self.filled >= self.needed


def needed_count(total: int) -> int:
    """핵심 단어 total개 중 채워야 하는 수. 90%에서 소수점을 버리고, 단어가 있으면 최소 1개."""
    if total == 0:
        return 0
    return max(1, total * REQUIRED_PERCENT // 100)


def _is_word(written: str, form: str) -> bool:
    """written이 form이거나 form에 조사가 붙은 것인지."""
    return written == form or (written.startswith(form) and written[len(form):] in _PARTICLES)


def _words_in(text: str, forms: dict[str, set[int]]) -> set[int]:
    """글에 들어 있는 핵심 단어의 번호들. forms: 정규화한 표현 → 핵심 단어 번호들.

    띄어쓰기를 다르게 했을 수 있어 이웃한 낱말을 이어 붙여 보고, 가장 긴 표현부터 찾습니다.
    """
    tokens = split_words(text)
    longest = max(map(len, forms), default=0) + max(map(len, _PARTICLES))
    found: set[int] = set()
    start = 0
    while start < len(tokens):
        best_form, best_end = "", start + 1
        written = ""
        for end in range(start, len(tokens)):
            written += tokens[end]
            if len(written) > longest:
                break
            for form in forms:
                if len(form) > len(best_form) and _is_word(written, form):
                    best_form, best_end = form, end + 1
        found |= forms.get(best_form, set())
        start = best_end
    return found


def count_filled(board: dict | None, keywords: Sequence[tuple[str, Iterable[str]]]) -> Coverage:
    """board: 판서 저장본(cards, boxes, lines). keywords: (표준 단어, 다른 표현들) 목록."""
    board = board or {}
    forms: dict[str, set[int]] = {}
    for number, (word, aliases) in enumerate(keywords):
        for form in filter(None, (normalize(t or "") for t in (word, *aliases))):
            forms.setdefault(form, set()).add(number)

    written = [(c["id"], c.get("text")) for c in board.get("cards", [])]
    written += [(c["id"], c.get("memo")) for c in board.get("cards", [])]
    written += [(b["id"], b.get("name")) for b in board.get("boxes", [])]
    written += [(ln["id"], ln.get("label")) for ln in board.get("lines", [])]

    filled: set[int] = set()
    counted: list[str] = []
    for item_id, text in written:
        found = _words_in(text or "", forms)
        filled |= found
        if found and item_id not in counted:
            counted.append(item_id)
    total = len(keywords)
    return Coverage(filled=len(filled), total=total, needed=needed_count(total), counted_ids=counted)


def session_coverage(db: Session, session_id: int, lesson_id: str) -> Coverage:
    """수업의 마지막 판서로 센 채움."""
    keywords = [
        (k.word, k.aliases or [])
        for k in db.scalars(select(Keyword).where(Keyword.lesson_id == lesson_id).order_by(Keyword.id))
    ]
    board = db.scalar(
        select(BoardSnapshot.data)
        .where(BoardSnapshot.session_id == session_id)
        .order_by(BoardSnapshot.version.desc())
        .limit(1)
    )
    return count_filled(board, keywords)
