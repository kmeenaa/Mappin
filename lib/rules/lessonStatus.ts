import type { Session } from "@/lib/types";

export type LessonStatus = "notStarted" | "inProgress" | "done";

// B2 차시 카드의 상태 (docs/screens.md B2: 아직/하는 중/끝남).
export function computeLessonStatus(lessonId: string, sessions: Session[]): LessonStatus {
  const relevant = sessions.filter((s) => s.lessonId === lessonId);
  if (relevant.length === 0) return "notStarted";
  if (relevant.some((s) => s.finishedAt === null)) return "inProgress";
  return "done";
}

export function inProgressSessionFor(lessonId: string, sessions: Session[]): Session | null {
  return sessions.find((s) => s.lessonId === lessonId && s.finishedAt === null) ?? null;
}
