import { describe, expect, it } from "vitest";
import { litLanternsFor, villageStageFor } from "@/lib/rules/village";

describe("villageStageFor", () => {
  it("열매 나무 수로 뒤 숲 단계를 정한다", () => {
    expect([0, 1, 3, 4, 10, 11, 40].map(villageStageFor)).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });
});

describe("litLanternsFor", () => {
  it("나무가 모두 열매 나무인 단원마다 등불이 하나 켜진다", () => {
    const fruit = { tree: "fruit" as const };
    const grown = { tree: "grown" as const };
    expect(litLanternsFor([[fruit, fruit], [fruit, grown], []])).toBe(1);
    expect(litLanternsFor([[fruit], [fruit]])).toBe(2);
  });

  it("잠긴 단원은 세지 않는다", () => {
    expect(litLanternsFor([[], []])).toBe(0);
  });
});
