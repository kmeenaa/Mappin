import { describe, expect, it } from "vitest";
import { SIN, STAGE_H, STAGE_W, toWorld } from "@/components/world/islandLayout";

describe("islandLayout", () => {
  it("도화지 가운데는 월드 원점이다", () => {
    const [x, y, z] = toWorld({ x: STAGE_W / 2, y: STAGE_H / 2 });
    expect(x).toBeCloseTo(0);
    expect(y).toBe(0);
    expect(z).toBeCloseTo(0);
  });

  it("도화지 아래쪽은 월드 z가 커지고, 기울기만큼 늘어난다", () => {
    const [, , z] = toWorld({ x: 512, y: 384 + 100 });
    expect(z).toBeCloseTo(100 / SIN);
  });
});
