import { beforeEach, describe, expect, it } from "vitest";
import { mockGetLetters, mockMarkLetterRead, type LetterContext } from "@/lib/api/mock/letters";
import { mockDevSkipDays } from "@/lib/api/mock/quizFlow";
import { mockToday } from "@/lib/api/mock/clock";

const base: LetterContext = { studentName: "별이", animal: "bear", firstBloomOn: null, hasFruitTree: false, unitAllFruit: false };

describe("받은 편지", () => {
  beforeEach(() => localStorage.clear());

  it("조건이 없으면 편지가 없다", () => {
    expect(mockGetLetters("c1", base)).toEqual([]);
  });

  it("조건을 채운 다음 날부터 편지가 보이고, 학생 이름만 끼워 넣는다", () => {
    const bloomDay = mockToday();
    expect(mockGetLetters("c1", { ...base, firstBloomOn: bloomDay })).toEqual([]);
    mockDevSkipDays(1);
    const [letter] = mockGetLetters("c1", { ...base, firstBloomOn: bloomDay });
    expect(letter.no).toBe(1);
    expect(letter.body).toContain("별이");
    expect(letter.from).not.toContain("곰");
    expect(letter.readAt).toBeNull();
  });

  it("편지를 닫으면 읽은 시각이 저장되고, 편지가 두 번 오지 않는다", () => {
    const bloomDay = mockToday();
    mockDevSkipDays(1);
    const [letter] = mockGetLetters("c1", { ...base, firstBloomOn: bloomDay });
    mockMarkLetterRead(letter.id);
    const again = mockGetLetters("c1", { ...base, firstBloomOn: bloomDay });
    expect(again).toHaveLength(1);
    expect(again[0].readAt).not.toBeNull();
  });
});
