import { describe, expect, it } from "vitest";
import { cardGap, freePosition, MIN_CARD_GAP } from "@/lib/rules/cardLayout";
import type { Card } from "@/lib/types";

const card = (id: string, x: number, y: number): Card => ({ id, text: id, memo: null, x, y });

describe("freePosition", () => {
  it("겹치지 않으면 그대로 둔다", () => {
    expect(freePosition([card("a", 0, 0)], "b", 300, 300)).toEqual({ x: 300, y: 300 });
  });
  it("완전히 겹치면 5px 넘게 떨어진 가장 가까운 자리로 옮긴다", () => {
    const cards = [card("a", 100, 100)];
    const p = freePosition(cards, "b", 100, 100);
    expect(cardGap(cards[0], p)).toBeGreaterThanOrEqual(MIN_CARD_GAP);
  });
  it("자기 자신과는 겹침으로 보지 않는다", () => {
    expect(freePosition([card("a", 100, 100)], "a", 100, 100)).toEqual({ x: 100, y: 100 });
  });
});
