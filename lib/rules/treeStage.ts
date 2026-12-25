import type { TreeStage } from "@/lib/types";

export const TREE_ORDER: TreeStage[] = ["none", "sprout", "sapling", "grown", "fruit"];

// B1 나무 단계 (docs/screens.md B1, PRD 3-10). 점수가 아니라 끝까지 해낸 것으로 자란다.
// 수업을 마치면 새싹, 쪽지시험 1회차(1일 뒤)를 통과하면 묘목, 2회차(7일 뒤)는 자란 나무, 3회차(30일 뒤)는 열매 나무.
// 기본 문제(basic)는 단계에 넣지 않는다. 한 번 오른 단계는 내려가지 않는다.
export function treeStageFor(input: { lessonFinished: boolean; passedRounds: number[] }): TreeStage {
  const passed = new Set(input.passedRounds);
  if (passed.has(3)) return "fruit";
  if (passed.has(2)) return "grown";
  if (passed.has(1)) return "sapling";
  if (input.lessonFinished) return "sprout";
  return "none";
}
