import { beforeEach, describe, expect, it } from "vitest";
import { mockDevGrantLetter, mockGetLetters, mockMarkLetterRead } from "@/lib/api/mock/letters";

const context = { studentName: "별이", animal: "bear" as const, firstBloomOn: null, hasFruitTree: false, unitAllFruit: false };

describe("mockDevGrantLetter", () => {
  beforeEach(() => window.localStorage.clear());

  it("편지를 1번부터 하나씩 오늘 도착으로 만든다", () => {
    expect(mockGetLetters("c1", context)).toHaveLength(0);
    mockDevGrantLetter("c1");
    expect(mockGetLetters("c1", context).map((l) => l.no)).toEqual([1]);
    mockDevGrantLetter("c1");
    expect(mockGetLetters("c1", context).map((l) => l.no)).toEqual([1, 2]);
  });

  it("셋 다 받은 뒤에는 마지막 편지를 안 읽은 상태로 되돌린다", () => {
    for (let i = 0; i < 3; i++) mockDevGrantLetter("c1");
    mockMarkLetterRead("c1-letter-3");
    expect(mockGetLetters("c1", context).find((l) => l.no === 3)?.readAt).not.toBeNull();
    mockDevGrantLetter("c1");
    expect(mockGetLetters("c1", context).find((l) => l.no === 3)?.readAt).toBeNull();
  });
});
