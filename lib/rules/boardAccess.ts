import type { Quiz } from "@/lib/types";

// 쪽지시험이 진행 중이면 그 차시의 판서는 열 수 없다.
export function isBoardLocked(sessionId: string, quizzes: Quiz[]): boolean {
  return quizzes.some((q) => q.sessionId === sessionId && q.status === "in_progress");
}
