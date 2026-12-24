import { describe, expect, it } from "vitest";
import { findSpacingDuplicate } from "@/lib/rules/cardDuplicate";
import type { Card } from "@/lib/types";

function card(text: string): Card {
  return { id: text, text, memo: null, x: 0, y: 0 };
}

describe("findSpacingDuplicate", () => {
  it("finds a card that differs only in spacing", () => {
    const cards = [card("광 합성")];
    expect(findSpacingDuplicate(cards, "광합성")?.text).toBe("광 합성");
  });

  it("does not match identical text", () => {
    const cards = [card("광합성")];
    expect(findSpacingDuplicate(cards, "광합성")).toBeNull();
  });

  it("does not match different words", () => {
    const cards = [card("호흡")];
    expect(findSpacingDuplicate(cards, "광합성")).toBeNull();
  });

  it("returns null for empty input", () => {
    const cards = [card("광합성")];
    expect(findSpacingDuplicate(cards, "   ")).toBeNull();
  });
});
