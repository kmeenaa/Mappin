import { describe, expect, it } from "vitest";
import tutorial from "@/content/lessons/tutorial.json";
import type { TutorialBoardData } from "@/lib/types";
import { lineIdOf, toBoard } from "./tutorialBoard";

const data = tutorial.board as TutorialBoardData;
const allCards = data.cards.map((c) => c.text);

describe("toBoard", () => {
  it("놓은 카드만 칠판에 올린다", () => {
    const board = toBoard(data, { cards: ["설탕", "소금"], links: {}, box: false, memo: false });
    expect(board.cards.map((c) => c.text)).toEqual(["설탕", "소금"]);
    expect(board.lines).toEqual([]);
    expect(board.boxes).toEqual([]);
  });

  it("선은 숨김, 말 없는 선, 말 있는 선으로 나뉜다", () => {
    const board = toBoard(data, { cards: allCards, links: { 0: "line", 1: "labeled", 2: "labeled" }, box: false, memo: false });
    expect(board.lines.map((l) => l.id)).toEqual([lineIdOf(0), lineIdOf(1), lineIdOf(2)]);
    expect(board.lines[0].label).toBeNull();
    expect(board.lines[1].label).toBe("물에 녹는 물질");
    expect(board.lines[2].label).toBeNull(); // 물→용매는 선 위를 비운다
  });

  it("상자와 메모는 켜졌을 때만 나온다", () => {
    const off = toBoard(data, { cards: allCards, links: {}, box: false, memo: false });
    expect(off.boxes).toHaveLength(0);
    expect(off.cards.every((c) => c.memo === null)).toBe(true);

    const on = toBoard(data, { cards: allCards, links: {}, box: true, memo: true });
    expect(on.boxes[0].name).toBe("녹는 가루");
    expect(on.boxes[0].cardIds).toEqual(["tutorial-설탕", "tutorial-소금"]);
    expect(on.cards.find((c) => c.text === "용액")?.memo).toBe("어디를 먹어도 맛이 같음");
  });
});
