import { describe, expect, it } from "vitest";
import { getBoardHelpLine, getBoardHelpState } from "@/lib/rules/boardHelp";
import type { Board, Box, Card } from "@/lib/types";

function card(partial: Partial<Card> & { id: string; text: string }): Card {
  return {
    memo: null,
    x: 0,
    y: 0,
    ...partial,
  };
}

function box(partial: Partial<Box> & { id: string; name: string; cardIds: string[] }): Box {
  return { x: 0, y: 0, w: 0, h: 0, ...partial };
}

function board(partial: Partial<Board>): Board {
  return { cards: [], boxes: [], lines: [], ...partial };
}

describe("getBoardHelpState", () => {
  it("is notStarted with no placed cards", () => {
    expect(getBoardHelpState(board({ cards: [] }))).toBe("notStarted");
  });

  it("is allInOneBox when every placed card is in the single box", () => {
    const b = board({
      cards: [card({ id: "c1", text: "뿌리" }), card({ id: "c2", text: "줄기" })],
      boxes: [box({ id: "box-1", name: "식물", cardIds: ["c1", "c2"] })],
    });
    expect(getBoardHelpState(b)).toBe("allInOneBox");
  });

  it("is loneCard when a placed card has no box while others do", () => {
    const b = board({
      cards: [card({ id: "c1", text: "뿌리" }), card({ id: "c2", text: "줄기" })],
      boxes: [box({ id: "box-1", name: "식물", cardIds: ["c1"] })],
    });
    expect(getBoardHelpState(b)).toBe("loneCard");
  });

  it("is groupedNoLinks when boxes exist but no links", () => {
    const b = board({
      cards: [card({ id: "c1", text: "뿌리" }), card({ id: "c2", text: "줄기" })],
      boxes: [
        box({ id: "box-1", name: "식물", cardIds: ["c1"] }),
        box({ id: "box-2", name: "동물", cardIds: ["c2"] }),
      ],
    });
    expect(getBoardHelpState(b)).toBe("groupedNoLinks");
  });

  it("is onTrack once a link exists across boxes", () => {
    const b = board({
      cards: [card({ id: "c1", text: "뿌리" }), card({ id: "c2", text: "줄기" })],
      boxes: [
        box({ id: "box-1", name: "식물", cardIds: ["c1"] }),
        box({ id: "box-2", name: "동물", cardIds: ["c2"] }),
      ],
      lines: [{ id: "l1", from: "c1", to: "c2", label: "" }],
    });
    expect(getBoardHelpState(b)).toBe("onTrack");
  });
});

describe("getBoardHelpLine", () => {
  it("gets more specific with each level and never invents a card name", () => {
    const b = board({ cards: [] });
    const unplaced = [card({ id: "c1", text: "뿌리" })];
    const state = getBoardHelpState(b);
    const level1 = getBoardHelpLine(b, state, 1, unplaced);
    const level2 = getBoardHelpLine(b, state, 2, unplaced);
    expect(level1).toBe("제일 중요한 카드를 가운데 놓아 볼까요?");
    expect(level2).toContain("뿌리");
  });
});
