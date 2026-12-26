import { describe, expect, it } from "vitest";
import { readyRatio } from "@/lib/rules/readyRatio";
import type { BoardCoverage } from "@/lib/types";

const cov = (filled: number, total: number, needed: number): BoardCoverage => ({
  filled,
  total,
  needed,
  left: Math.max(0, needed - filled),
  passed: filled >= needed,
  countedIds: [],
});

describe("readyRatio", () => {
  it("아직 저장한 적이 없으면 0", () => {
    expect(readyRatio(null)).toBe(0);
  });
  it("필요한 개수까지는 80%까지 비례해서 오른다", () => {
    expect(readyRatio(cov(0, 20, 18))).toBe(0);
    expect(readyRatio(cov(9, 20, 18))).toBeCloseTo(0.4);
    expect(readyRatio(cov(18, 20, 18))).toBeCloseTo(0.8);
  });
  it("필요한 개수를 넘으면 남은 20%를 채운다", () => {
    expect(readyRatio(cov(19, 20, 18))).toBeCloseTo(0.9);
    expect(readyRatio(cov(20, 20, 18))).toBe(1);
  });
  it("전체와 필요한 개수가 같으면 채우는 순간 가득 찬다", () => {
    expect(readyRatio(cov(4, 4, 4))).toBe(1);
  });
});
