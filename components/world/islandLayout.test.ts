import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ISLAND_OUTLINE, LANDMARKS, MODEL_BASE, SCENERY, SIN, STAGE_H, STAGE_W, toWorld } from "@/components/world/islandLayout";

function modelPath(model: string) {
  return path.join(process.cwd(), "public", MODEL_BASE, `${model}.glb`);
}

describe("islandLayout", () => {
  it("도화지 가운데가 월드 원점이다", () => {
    expect(toWorld({ x: STAGE_W / 2, y: STAGE_H / 2 })).toEqual([0, 0, 0]);
  });

  it("도화지 아래쪽은 월드 z가 커지고, 기울기만큼 늘어난다", () => {
    const [, , z] = toWorld({ x: 512, y: 384 + 100 });
    expect(z).toBeCloseTo(100 / SIN);
  });

  it("대단원 1~4 구역마다 랜드마크가 있다", () => {
    expect(Object.keys(LANDMARKS).map(Number)).toEqual([1, 2, 3, 4]);
  });

  it("배치에 쓴 모델 파일이 모두 있다", () => {
    const models = [...Object.values(LANDMARKS).map((l) => l.model), ...SCENERY.map((p) => p.model)];
    for (const model of new Set(models)) {
      expect(existsSync(modelPath(model)), `${model}.glb`).toBe(true);
    }
  });

  it("섬 둘레는 도화지 안에 있다", () => {
    for (const p of ISLAND_OUTLINE) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(STAGE_W);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(STAGE_H);
    }
  });
});
