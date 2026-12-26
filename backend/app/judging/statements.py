"""판서와 설명을 찾는 LLM이 읽을 문장 목록으로 바꿉니다.

판서 → "벼 -먹혀요-> 메뚜기", 양쪽 화살표는 "뼈 <-도와요-> 근육", "벼 카드는 생산자 상자에 있음", "벼: 햇빛으로 양분을 만들어"
설명 → 아이가 보낸 글 그대로

문장은 아이가 말한 순서(오래된 것부터)로 놓습니다. 같은 내용을 다르게 말하면 나중 말이 이기기 때문입니다.
판서 문장의 시각은 '그 문장이 판서에 처음 나타난 시각'입니다. 카드를 옮기기만 해도 판서 새 버전이
생기는데, 그때마다 예전 선이 '방금 한 말'이 되면 나중에 말로 고친 내용을 덮어 버리기 때문입니다.
"""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from typing import Literal


@dataclass(frozen=True)
class Statement:
    id: str  # 판서 b1, b2… / 설명 e{설명 id}
    source: Literal["board", "speech"]  # speech = 설명(글이나 음성)
    text: str
    at: datetime | None = None  # 정렬용 시각


def board_texts(board: dict) -> list[str]:
    """판서 JSON 하나를 문장들로 바꿉니다. 선 → 상자 → 카드 메모 순서, 같은 문장은 한 번만.

    아직 칠판에 놓지 않은 카드(placed가 false)는 가르친 것이 아니라서 뺍니다.
    """
    waiting = {c["id"] for c in board.get("cards", []) if not c.get("placed", True)}
    cards = {c["id"]: c for c in board.get("cards", []) if c["id"] not in waiting}
    boxes = {b["id"]: b for b in board.get("boxes", [])}

    def name(node_id: str) -> str:
        if node_id in cards:
            return cards[node_id].get("text") or "(빈 카드)"
        if node_id in boxes:
            return boxes[node_id].get("name") or "(이름 없는 상자)"
        return "(없는 카드)"

    texts: list[str] = []
    for line in board.get("lines", []):
        if line["from"] in waiting or line["to"] in waiting:
            continue
        label = (line.get("label") or "").strip()
        start = "<-" if line.get("direction") == "both" else "-"
        arrow = f" {start}{label}-> " if label else f" {start}> "
        texts.append(f"{name(line['from'])}{arrow}{name(line['to'])}")
    for box in boxes.values():
        box_name = (box.get("name") or "").strip()
        if not box_name:
            continue
        for card_id in box.get("card_ids", []):
            if card_id in cards and cards[card_id].get("text"):
                texts.append(f"{cards[card_id]['text']} 카드는 {box_name} 상자에 있음")
    for card in cards.values():
        memo = (card.get("memo") or "").strip()
        if memo and card.get("text"):
            texts.append(f"{card['text']}: {memo}")
    return list(dict.fromkeys(texts))


def board_statements(snapshots: Iterable[tuple[dict, datetime | None]]) -> list[Statement]:
    """판서 저장본들(버전 순서)을 받아, 마지막 판서의 문장마다 처음 나타난 시각을 붙입니다.

    지웠다가 다시 그린 문장은 다시 그린 시각을 씁니다.
    """
    first_seen: dict[str, datetime | None] = {}
    current: list[str] = []
    for data, at in snapshots:
        texts = board_texts(data)
        for text in texts:
            if text not in current:
                first_seen[text] = at
        current = texts
    return [
        Statement(id=f"b{i}", source="board", text=text, at=first_seen[text])
        for i, text in enumerate(current, start=1)
    ]


def explanation_statement(explanation_id: int | str, text: str, at: datetime | None) -> Statement:
    return Statement(id=f"e{explanation_id}", source="speech", text=text, at=at)


def in_order(statements: Iterable[Statement]) -> list[Statement]:
    """시각 순서로 정렬합니다. 시각이 같으면 판서가 먼저, 그다음은 원래 순서."""
    indexed = list(enumerate(statements))
    indexed.sort(
        key=lambda pair: (
            pair[1].at is not None,
            pair[1].at or datetime.min,
            pair[1].source != "board",
            pair[0],
        )
    )
    return [s for _, s in indexed]
