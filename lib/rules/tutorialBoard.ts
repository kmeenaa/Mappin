import type { Board, Box, Card, Line, TutorialBoardData } from "@/lib/types";

export type TutorialLinkMode = "hidden" | "line" | "labeled";

type BoardShown = {
  cards: string[];
  links: Record<number, TutorialLinkMode>;
  box: boolean;
  memo: boolean;
};

// 튜토리얼 시연 판서를 실제 판서 데이터 모양(Board)으로 바꾼다. 실제 칠판 그림(BoardCanvas)이 그대로 그려 준다.
// shown은 지금 칠판에 보이는 것: 놓은 카드, 선(없음/말 없는 선/말 있는 선), 상자, 메모.
export function toBoard(board: TutorialBoardData, shown: BoardShown): Board {
  const idOf = (text: string) => `tutorial-${text}`;
  const cards: Card[] = board.cards
    .filter((c) => shown.cards.includes(c.text))
    .map((c) => ({ id: idOf(c.text), text: c.text, memo: shown.memo && board.memo.card === c.text ? board.memo.text : null, x: c.x, y: c.y }));

  const lines: Line[] = [];
  board.links.forEach((link, i) => {
    const mode = shown.links[i];
    if (mode === undefined || mode === "hidden") return;
    lines.push({ id: lineIdOf(i), from: idOf(link.from), to: idOf(link.to), label: mode === "labeled" ? link.label : null });
  });

  const boxes: Box[] = shown.box ? [{ id: "tutorial-box", name: board.box.name, cardIds: board.box.cards.map(idOf), x: 0, y: 0, w: 0, h: 0 }] : [];
  return { cards, lines, boxes };
}

export function lineIdOf(index: number): string {
  return `tutorial-line-${index}`;
}
