import { describe, expect, it } from "vitest";
import { cardGap, freePosition, MIN_CARD_GAP, MIN_LINK_GAP, separateForLink } from "@/lib/rules/cardLayout";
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

describe("separateForLink", () => {
  it("이미 100px 넘게 떨어져 있으면 움직이지 않는다", () => {
    expect(separateForLink([card("a", 0, 0), card("b", 300, 0)], "a", "b")).toBeNull();
  });
  it("가까우면 뒤에 고른 카드를 100px 넘게 떨어뜨린다", () => {
    const cards = [card("a", 100, 100), card("b", 210, 100)];
    const p = separateForLink(cards, "a", "b");
    expect(p).not.toBeNull();
    expect(cardGap(cards[0], p!)).toBeGreaterThanOrEqual(MIN_LINK_GAP);
  });
  it("옮긴 자리는 다른 카드와 겹치지 않는다", () => {
    const cards = [card("a", 100, 100), card("b", 210, 100), card("c", 400, 100)];
    const p = separateForLink(cards, "a", "b")!;
    expect(cardGap(cards[2], p)).toBeGreaterThanOrEqual(MIN_CARD_GAP);
  });
});
