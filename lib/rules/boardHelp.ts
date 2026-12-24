import type { Board, Card } from "@/lib/types";
import { boardHelp } from "@/content/guide";

export type BoardHelpState = "notStarted" | "allInOneBox" | "loneCard" | "groupedNoLinks" | "onTrack";

function groupedCardIds(board: Board): Set<string> {
  return new Set(board.boxes.flatMap((box) => box.cardIds));
}

// 판서 상태를 PRD 3-2 도움말 표의 네 가지 상황 중 하나로 본다.
export function getBoardHelpState(board: Board): BoardHelpState {
  const placed = board.cards;
  if (placed.length === 0) return "notStarted";

  const grouped = groupedCardIds(board);

  if (
    board.boxes.length === 1 &&
    board.lines.length === 0 &&
    placed.length > 1 &&
    placed.every((card) => board.boxes[0].cardIds.includes(card.id))
  ) {
    return "allInOneBox";
  }

  if (board.boxes.length > 0 && placed.some((card) => !grouped.has(card.id))) {
    return "loneCard";
  }

  if (board.boxes.length > 0 && board.lines.length === 0) {
    return "groupedNoLinks";
  }

  return "onTrack";
}

function pickTwoCards(board: Board, state: BoardHelpState, unplacedCards: Card[]): [string, string] {
  if (state === "notStarted") {
    // 아직 놓은 카드가 없으니 쓴 카드(아직 놓지 않은 카드) 중에서 고른다.
    return [unplacedCards[0]?.text ?? "", unplacedCards[1]?.text ?? unplacedCards[0]?.text ?? ""];
  }

  const placed = board.cards;
  const fallback: [string, string] = [placed[0]?.text ?? "", placed[1]?.text ?? placed[0]?.text ?? ""];

  if (state === "allInOneBox" && placed.length >= 2) {
    return [placed[0].text, placed[1].text];
  }
  if (state === "loneCard") {
    const grouped = groupedCardIds(board);
    const lone = placed.find((card) => !grouped.has(card.id));
    const other = placed.find((card) => grouped.has(card.id));
    return [lone?.text ?? fallback[0], other?.text ?? fallback[1]];
  }
  return fallback;
}

// 같은 상황에서 다시 누르면 한 단계씩 구체적으로 바뀐다. 3단계까지 (PRD 3-2).
export function getBoardHelpLine(board: Board, state: BoardHelpState, level: 1 | 2 | 3, unplacedCards: Card[] = []): string {
  if (state === "onTrack") return boardHelp.onTrack;
  const [card1, card2] = pickTwoCards(board, state, unplacedCards);
  const template = boardHelp[state][level - 1];
  return template(card1, card2);
}
