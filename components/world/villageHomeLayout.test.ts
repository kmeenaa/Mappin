import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { HOME_FOREST_COUNTS, HOME_FOREST_TREES, HOME_SCHOOL_URL } from "@/components/world/villageHomeLayout";
import { TREE_STAGES } from "@/components/world/villageLayout";

const publicPath = (url: string) => path.join(process.cwd(), "public", url);

describe("villageHomeLayout", () => {
  it("뒤 숲 단계마다 보이는 나무 수가 자리 수를 넘지 않는다", () => {
    expect(HOME_FOREST_COUNTS).toEqual([0, 3, 6, 10]);
    expect(Math.max(...HOME_FOREST_COUNTS)).toBeLessThanOrEqual(HOME_FOREST_TREES.length);
  });

  it("뒤 숲과 학교에 쓰는 모델 파일이 있다", () => {
    const urls = new Set([HOME_SCHOOL_URL, ...HOME_FOREST_TREES.map((t) => TREE_STAGES[t.tree].url)]);
    for (const url of urls) expect(existsSync(publicPath(url)), url).toBe(true);
  });
});
