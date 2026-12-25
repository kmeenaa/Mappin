import type { TreeStage } from "@/lib/types";

// B0 홈 마을의 뒤 숲 단계. 모든 과목의 열매 나무 수로 정한다: 0그루, 1~3, 4~10, 11그루 이상.
export function villageStageFor(fruitTrees: number): 0 | 1 | 2 | 3 {
  if (fruitTrees >= 11) return 3;
  if (fruitTrees >= 4) return 2;
  if (fruitTrees >= 1) return 1;
  return 0;
}

// 길의 등불: 단원 하나의 나무가 모두 열매 나무가 되면 하나씩 켜진다. 잠긴 단원(나무 없음)은 세지 않는다.
export function litLanternsFor(units: { tree: TreeStage }[][]): number {
  return units.filter((nodes) => nodes.length > 0 && nodes.every((n) => n.tree === "fruit")).length;
}
