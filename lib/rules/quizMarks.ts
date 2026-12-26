import type { QuizResult } from "@/lib/types";

// 채점 표시: 답을 맞게 골랐지만 이유를 몰라 "헷갈림"인 문제도 O로 긋는다. 틀린 답으로 보이지 않게 하되,
// 다시 설명할 기회(헷갈림 처리)는 그대로 둔다 (docs/screens.md D3, PRD 3-7).
export function isMarkedCorrect(result: QuizResult | null | undefined): boolean {
  if (!result) return false;
  return result.state === "correct" || (result.state === "confused" && result.aiCorrect);
}

/** O로 그었지만 학생이 "맞았지만 헷갈려요"라고 말해야 하는 문제 */
export function isCorrectButConfused(result: QuizResult | null | undefined): boolean {
  return Boolean(result && result.state === "confused" && result.aiCorrect);
}
