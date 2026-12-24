import type { Quiz } from "@/lib/types";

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
