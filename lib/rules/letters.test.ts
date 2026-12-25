import { describe, expect, it } from "vitest";
import { letterArrivals } from "@/lib/rules/letters";

const base = { today: "2026-03-10", firstBloomOn: null, hasFruitTree: false, unitAllFruit: false, known: {} };

describe("letterArrivals", () => {
  it("조건이 없으면 편지가 없다", () => {
    expect(letterArrivals(base)).toEqual({});
  });
  it("첫 꽃이 핀 다음 날 1번 편지", () => {
    expect(letterArrivals({ ...base, firstBloomOn: "2026-03-08" })).toEqual({ 1: "2026-03-09" });
  });
  it("열매 나무가 생긴 다음 날 2번 편지, 한 단원이 모두 열매 나무가 된 다음 날 3번 편지", () => {
    expect(letterArrivals({ ...base, hasFruitTree: true, unitAllFruit: true })).toEqual({ 2: "2026-03-11", 3: "2026-03-11" });
  });
  it("이미 정해진 도착일은 바뀌지 않는다", () => {
    expect(letterArrivals({ ...base, hasFruitTree: true, known: { 2: "2026-03-01" } })).toEqual({ 2: "2026-03-01" });
  });
});
