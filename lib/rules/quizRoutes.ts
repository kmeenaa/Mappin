import type { Quiz, QuizItem } from "@/lib/types";

// 쪽지시험/기본문제 상태별 주소. 다시 로드해도 지금 있어야 할 화면으로 보낸다.
export function routeForQuiz(quiz: Quiz): string {
  switch (quiz.status) {
    case "scheduled":
      return `/quiz/${quiz.id}`;
    case "in_progress":
      return `/quiz/${quiz.id}/solve`;
    case "done":
      return `/quiz/${quiz.id}/done`;
  }
}

/**
 * 다음에 다시 설명할 문제: 아직 못 맞혔고 기회가 남은 문제. 지금 문제의 뒤에서 먼저 찾고, 없으면 처음부터 찾는다.
 * 없으면(모두 맞았거나 기회를 다 썼으면) null.
 */
export function nextReteachItem(quiz: Quiz, currentItemId: string | null = null): QuizItem | null {
  const now = quiz.items.findIndex((item) => item.itemId === currentItemId);
  const inOrder = [...quiz.items.slice(now + 1), ...quiz.items.slice(0, now + 1)];
  return inOrder.find(({ result }) => result && result.state !== "correct" && result.reExplainsLeft > 0) ?? null;
}
