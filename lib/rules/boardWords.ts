import type { Board } from "@/lib/types";

/** 아이가 판서에 쓴 말(카드, 상자, 선). 음성 인식의 힌트와 비슷한 소리 고치기에는 이 말만 쓴다 (docs/screens.md 3-6) */
export function boardWords(board: Board | null): string[] {
  if (!board) return [];
  return [
    ...board.cards.map((card) => card.text),
    ...board.boxes.map((box) => box.name),
    ...board.lines.map((line) => line.label ?? ""),
  ].filter((word) => word.trim() !== "");
}
