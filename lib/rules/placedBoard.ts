import type { Board } from "@/lib/types";

// 지난 판서를 보여 줄 때는 칠판에 놓은 카드만 쓴다.
// 서버는 노트와 서랍의 카드(`placed: false`, 좌표 0,0)도 함께 보내므로, 그대로 그리면 왼쪽 위에 겹쳐 쌓인다.
export function placedBoard(board: Board): Board {
  const cards = board.cards.filter((card) => card.placed !== false);
  const ids = new Set(cards.map((card) => card.id));
  return {
    cards,
    boxes: board.boxes.map((box) => ({ ...box, cardIds: box.cardIds.filter((id) => ids.has(id)) })),
    lines: board.lines.filter((line) => ids.has(line.from) && ids.has(line.to)),
  };
}
