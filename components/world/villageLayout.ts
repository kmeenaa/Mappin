import type { TreeStage } from "@/lib/types";

// 나무 단계 -> 모델 (B1, 홈 뒤 숲). 사과나무 5단계 모델이고, 빈 땅은 흙더미 모델이다.
// 모든 단계가 같은 크기 규칙(units: 모델 가로 길이)으로 만들어져, 같은 배율로 그리면 흙 받침이 같은 크기로 보인다.
const GARDEN = "/models/garden";
export const TREE_STAGES: Record<TreeStage, { url: string; units: number }> = {
  none: { url: `${GARDEN}/apple-tree-stage1-soil-web.glb`, units: 1.9 },
  sprout: { url: `${GARDEN}/apple-tree-stage2-sprout-web.glb`, units: 1.9 },
  sapling: { url: `${GARDEN}/apple-tree-stage3-sapling-web.glb`, units: 1.89 },
  grown: { url: `${GARDEN}/apple-tree-stage4-grown-tree-web.glb`, units: 1.58 },
  fruit: { url: `${GARDEN}/apple-tree-stage5-apple-tree-web.glb`, units: 1.49 },
};
/** 숲(B1)에서 모델 길이 1이 화면에서 차지하는 픽셀 */
export const FOREST_TREE_PX_PER_UNIT = 46;
