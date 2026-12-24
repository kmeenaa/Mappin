import type { LessonStep } from "@/lib/types";

// 수업 단계별 주소.
export function routeForStep(step: LessonStep, sessionId: string): string {
  switch (step) {
    case "keywords":
      return `/session/${sessionId}/keywords`;
    case "board":
      return `/session/${sessionId}/board`;
    case "explain":
      return `/session/${sessionId}/explain`;
    case "question":
      return `/session/${sessionId}/question`;
    case "check":
      return `/session/${sessionId}/check`;
    case "done":
      return `/session/${sessionId}/done`;
  }
}
