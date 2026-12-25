import { describe, expect, it } from "vitest";
import { flowerStageFor } from "@/lib/rules/garden";

describe("flowerStageFor", () => {
  it("물 준 횟수에 따라 씨앗 → 새싹 → 잎 → 봉오리 → 꽃", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(flowerStageFor)).toEqual(["seed", "seed", "sprout", "sprout", "leaf", "leaf", "bud", "bloom"]);
  });
});
