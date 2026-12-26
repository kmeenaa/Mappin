import { describe, expect, it } from "vitest";
import { placedBoard } from "./placedBoard";
import type { Board } from "@/lib/types";

const board: Board = {
  cards: [
    { id: "a", text: "벼", memo: null, x: 100, y: 80, placed: true },
    { id: "b", text: "뱀", memo: null, x: 200, y: 80 },
    { id: "u", text: "매", memo: null, x: 0, y: 0, placed: false },
  ],
  boxes: [{ id: "x", name: "생물", cardIds: ["a", "u"], x: 0, y: 0, w: 10, h: 10 }],
  lines: [
    { id: "l1", from: "a", to: "b", label: null },
    { id: "l2", from: "a", to: "u", label: null },
  ],
};

describe("placedBoard", () => {
  it("놓지 않은 카드와 그 카드에 닿은 선, 상자 속 이름을 뺀다", () => {
    const result = placedBoard(board);
    expect(result.cards.map((c) => c.id)).toEqual(["a", "b"]);
    expect(result.lines.map((l) => l.id)).toEqual(["l1"]);
    expect(result.boxes[0].cardIds).toEqual(["a"]);
  });
  it("placed 값이 없으면 놓은 카드로 본다", () => {
    expect(placedBoard(board).cards.some((c) => c.id === "b")).toBe(true);
  });
});
