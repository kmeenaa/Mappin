"""판서의 핵심 단어 채움: 차시의 핵심 단어 중 몇 개를 아이가 카드나 상자 이름으로 썼는지 셉니다.

- 카드 글자와 상자 이름만 셉니다. 선 위의 말과 카드 메모는 세지 않습니다.
- 표준 단어나 '다른 표현'과 같으면 채운 것으로 칩니다. 띄어쓰기와 문장부호 차이는 봐줍니다
  (예: '펌프작용' = '펌프 작용', '영양분' = '양분'의 다른 표현).
- '잘못 들릴 수 있는 말'은 세지 않습니다. 다른 낱말일 수 있기 때문입니다 (예: '밤' ≠ '뱀').
- 기준은 핵심 단어의 90%이고 소수점은 버립니다 (9개면 8개). 이만큼 채워야 설명으로 넘어갑니다.
- 아이에게 빠진 단어를 알려 주지 않습니다. 교과서를 다시 보고 찾게 하려고 개수만 돌려줍니다.
"""

from collections.abc import Iterable, Sequence
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.judging.quotes import normalize
from app.models import BoardSnapshot, Keyword

REQUIRED_PERCENT = 90


@dataclass(frozen=True)
class Coverage:
    filled: int  # 채운 핵심 단어 수
    total: int  # 차시의 핵심 단어 수
    needed: int  # 넘어가려면 채워야 하는 수
    counted_ids: list[str]  # 핵심 단어로 인정된 카드·상자 id (판서 화면에서 표시용)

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


def count_filled(board: dict | None, keywords: Sequence[tuple[str, Iterable[str]]]) -> Coverage:
    """board: 판서 저장본(cards, boxes). keywords: (표준 단어, 다른 표현들) 목록."""
    written: list[tuple[str, str]] = []  # (카드·상자 id, 정규화한 글자)
    for card in (board or {}).get("cards", []):
        written.append((card["id"], normalize(card.get("text") or "")))
    for box in (board or {}).get("boxes", []):
        written.append((box["id"], normalize(box.get("name") or "")))

    filled = 0
    counted: list[str] = []
    for word, aliases in keywords:
        forms = {normalize(t) for t in (word, *aliases) if t and normalize(t)}
        hits = [item_id for item_id, text in written if text in forms]
        if hits:
            filled += 1
            counted.extend(i for i in hits if i not in counted)
    return Coverage(filled=filled, total=len(keywords), needed=needed_count(len(keywords)), counted_ids=counted)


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
