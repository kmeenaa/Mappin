import type { HomeTask, LessonPublic, Quiz, Session, WeekPlan } from "@/lib/types";

// B0 홈 화면의 여덟 상황 중 하나를 고른다 (docs/screens.md B0 표).
export function computeHomeTask(input: {
  sessions: Session[];
  quizzes: Quiz[];
  lessons: LessonPublic[];
  weekPlan: WeekPlan | null;
  practiceDone?: boolean;
}): HomeTask {
  const { sessions, quizzes, lessons, weekPlan, practiceDone = true } = input;

  const inProgressSession = sessions.find((s) => s.finishedAt === null);
  if (inProgressSession) {
    const lesson = lessons.find((l) => l.id === inProgressSession.lessonId);
    return { kind: "resume", target: "session", id: inProgressSession.id, title: lesson?.title ?? "" };
  }

  const inProgressQuiz = quizzes.find((q) => q.status === "in_progress");
  if (inProgressQuiz) {
    const lesson = lessons.find((l) => l.id === inProgressQuiz.lessonId);
    return { kind: "resume", target: "quiz", id: inProgressQuiz.id, title: lesson?.title ?? "" };
  }

  if (!practiceDone && sessions.length === 0) {
    return { kind: "practice" };
  }

  if (weekPlan === null) {
    return { kind: "plan" };
  }

  const todaysQuiz = quizzes.find((q) => q.status === "scheduled");
  if (todaysQuiz) {
    const lesson = lessons.find((l) => l.id === todaysQuiz.lessonId);
    return { kind: "quiz", quizId: todaysQuiz.id, title: lesson?.title ?? "" };
  }

  const attemptedLessonIds = new Set(sessions.map((s) => s.lessonId));
  const nextLesson = lessons.find((l) => !attemptedLessonIds.has(l.id));
  if (nextLesson) {
    return { kind: "lesson", lessonId: nextLesson.id, title: nextLesson.title };
  }

  const anyUnresolvedQuiz = quizzes.some((q) => q.status === "scheduled");
  const anyUnfinishedSession = sessions.some((s) => s.finishedAt === null);
  if (!anyUnresolvedQuiz && !anyUnfinishedSession && sessions.length > 0) {
    return { kind: "finished" };
  }

  return { kind: "free" };
}
