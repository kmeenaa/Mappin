import { describe, expect, it } from "vitest";
import { boxesAfterCardDrop } from "@/lib/rules/boxGeometry";
import type { Board, Card } from "@/lib/types";

const card = (id: string, x: number, y: number): Card => ({ id, text: id, memo: null, x, y });

// a, b를 묶은 상자는 (a:0,0)~(b:200,0) 둘레에 그려진다
function board(extra: Card[], members = ["a", "b"]): Board {
  return {
    cards: [card("a", 0, 0), card("b", 200, 0), ...extra],
    boxes: [{ id: "box", name: "무리", cardIds: members, x: 0, y: 0, w: 0, h: 0 }],
    lines: [],
  };
}

describe("boxesAfterCardDrop", () => {
  it("상자 안에 놓은 카드는 그 상자에 함께 묶인다", () => {
    const b = board([card("c", 100, 400)]);
    expect(boxesAfterCardDrop(b, "c", 100, 10)[0].cardIds).toEqual(["a", "b", "c"]);
  });

  it("상자 밖에 놓으면 묶이지 않는다", () => {
    const b = board([card("c", 100, 400)]);
    expect(boxesAfterCardDrop(b, "c", 100, 450)[0].cardIds).toEqual(["a", "b"]);
  });

  it("상자 안에서 조금 옮기면 그대로 든다", () => {
    expect(boxesAfterCardDrop(board([]), "a", 10, 10)[0].cardIds).toEqual(["a", "b"]);
  });

  it("상자 밖으로 끌어내면 그 상자에서 빠진다", () => {
    const b = board([card("c", 100, 10)], ["a", "b", "c"]);
    expect(boxesAfterCardDrop(b, "c", 100, 500)[0].cardIds).toEqual(["a", "b"]);
  });

  it("카드가 하나뿐인 상자는 그대로 둔다", () => {
    const b: Board = { cards: [card("a", 500, 500)], boxes: [{ id: "solo", name: "혼자", cardIds: ["a"], x: 0, y: 0, w: 0, h: 0 }], lines: [] };
    expect(boxesAfterCardDrop(b, "a", 0, 0)[0].cardIds).toEqual(["a"]);
  });

  it("바깥 상자에도 함께 묶인다", () => {
    const b: Board = {
      cards: [card("a", 0, 0), card("b", 200, 0), card("d", 600, 0), card("c", 100, 600)],
      boxes: [
        { id: "inner", name: "안", cardIds: ["a", "b"], x: 0, y: 0, w: 0, h: 0 },
        { id: "outer", name: "밖", cardIds: ["a", "b", "d"], x: 0, y: 0, w: 0, h: 0 },
      ],
      lines: [],
    };
    expect(boxesAfterCardDrop(b, "c", 100, 10).map((box) => box.cardIds.includes("c"))).toEqual([true, true]);
  });

  it("안쪽 상자에서만 빠지고 바깥 상자 안이면 바깥에는 남는다", () => {
    const b: Board = {
      cards: [card("a", 0, 0), card("b", 200, 0), card("d", 600, 0), card("c", 100, 10)],
      boxes: [
        { id: "inner", name: "안", cardIds: ["a", "b", "c"], x: 0, y: 0, w: 0, h: 0 },
        { id: "outer", name: "밖", cardIds: ["a", "b", "c", "d"], x: 0, y: 0, w: 0, h: 0 },
      ],
      lines: [],
    };
    const boxes = boxesAfterCardDrop(b, "c", 400, 10);
    expect(boxes[0].cardIds).toEqual(["a", "b"]);
    expect(boxes[1].cardIds).toEqual(["a", "b", "c", "d"]);
  });
});
