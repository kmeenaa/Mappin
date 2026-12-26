import type { LessonStep } from "@/lib/types";

// 수업 단계의 순서. 진행 단계 알약과 "되돌아가기" 판단에 함께 쓴다.
export const LESSON_STEPS: LessonStep[] = ["keywords", "board", "explain", "question", "check", "done"];

export function isEarlierStep(a: LessonStep, b: LessonStep): boolean {
  return LESSON_STEPS.indexOf(a) < LESSON_STEPS.indexOf(b);
}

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
