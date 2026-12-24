import type { LessonPublic, Quiz, Round, Session } from "@/lib/types";

export type LessonStatus = "notStarted" | "lessonDone" | "reviewing" | "reviewDone";

export type QuizResultCounts = { correct: number; wrong: number; forgot: number; unknown: number };

export type QuizRoundSummary = {
  round: Round;
  dueDate: string;
  status: Quiz["status"];
  results: QuizResultCounts | null;
};

export type LessonProgress = {
  lessonId: string;
  title: string;
  status: LessonStatus;
  quizzes: QuizRoundSummary[];
};

function countResults(quiz: Quiz): QuizResultCounts | null {
  if (quiz.items.length === 0 || quiz.items.every((item) => !item.result)) {
    return null;
  }
  const counts: QuizResultCounts = { correct: 0, wrong: 0, forgot: 0, unknown: 0 };
  for (const item of quiz.items) {
    if (!item.result) continue;
    if (item.result.state === "correct") {
      counts.correct += 1;
    } else if (item.result.state === "forgotten") {
      counts.forgot += 1;
    } else if (item.result.state === "unknown") {
      counts.unknown += 1;
    } else {
      counts.wrong += 1;
    }
  }
  return counts;
}

export function computeLessonProgress(input: { lessons: LessonPublic[]; sessions: Session[]; quizzes: Quiz[] }): LessonProgress[] {
  const { lessons, sessions, quizzes } = input;
  return lessons.map((lesson) => {
    const session = sessions.find((s) => s.lessonId === lesson.id);
    const lessonQuizzes = quizzes
      .filter((q) => q.lessonId === lesson.id)
      .sort((a, b) => a.roundNo - b.roundNo);

    let status: LessonStatus;
    if (!session) {
      status = "notStarted";
    } else if (lessonQuizzes.some((q) => q.roundNo === 3 && q.status === "done")) {
      status = "reviewDone";
    } else if (lessonQuizzes.length > 0) {
      status = "reviewing";
    } else {
      status = "lessonDone";
    }

    return {
      lessonId: lesson.id,
      title: lesson.title,
      status,
      quizzes: lessonQuizzes.map((q) => ({
        round: q.roundNo as Round,
        dueDate: q.dueDate,
        status: q.status,
        results: countResults(q),
      })),
    };
  });
}
