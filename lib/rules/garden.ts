import type { FlowerStage } from "@/lib/types";

export const WATER_TO_BLOOM = 7;

// B2 꽃 단계 (docs/screens.md B2). 물 준 횟수 1은 씨앗, 2~3은 새싹, 4~5는 잎, 6은 봉오리, 7은 활짝 핀 꽃.
export function flowerStageFor(waterCount: number): FlowerStage {
  if (waterCount >= 7) return "bloom";
  if (waterCount >= 6) return "bud";
  if (waterCount >= 4) return "leaf";
  if (waterCount >= 2) return "sprout";
  return "seed";
}
