import type { HomeTask, LessonPublic, Quiz, Session, WeekPlan } from "@/lib/types";

type HomeInput = {
  sessions: Session[];
  quizzes: Quiz[];
  lessons: LessonPublic[];
  weekPlan: WeekPlan | null;
  practiceDone?: boolean;
};

const MAX_HOME_TASKS = 2;

// B0 홈 화면의 오늘 할 일 카드. 표의 순서대로 해당하는 것을 모아 최대 2개를 돌려준다.
// 하나도 없으면 "오늘 할 일 끝"(7)이나 "정한 일이 없음"(8) 한 장을 돌려준다.
// 건너뛴 쪽지시험(4)은 아직 데이터가 없어 만들지 않는다.
export function computeHomeTasks(input: HomeInput): HomeTask[] {
  const { sessions, quizzes, lessons, weekPlan, practiceDone = true } = input;
  const tasks: HomeTask[] = [];

  const inProgressSession = sessions.find((s) => s.finishedAt === null);
  if (inProgressSession) {
    const lesson = lessons.find((l) => l.id === inProgressSession.lessonId);
    tasks.push({ kind: "resume", target: "session", id: inProgressSession.id, title: lesson?.title ?? "" });
  }

  // 수업 직후의 확인 문제(기본 문제)는 쪽지시험이 아니다. 아직 끝내지 않았으면 확인 문제 화면으로 이어 간다.
  const pendingCheck = quizzes.find((q) => q.kind === "basic" && q.status !== "done");
  if (pendingCheck) {
    const lesson = lessons.find((l) => l.id === pendingCheck.lessonId);
    tasks.push({ kind: "resume", target: "check", id: pendingCheck.sessionId, title: lesson?.title ?? "" });
  }

  const inProgressQuiz = quizzes.find((q) => q.kind === "quiz" && q.status === "in_progress");
  if (inProgressQuiz) {
    const lesson = lessons.find((l) => l.id === inProgressQuiz.lessonId);
    tasks.push({ kind: "resume", target: "quiz", id: inProgressQuiz.id, title: lesson?.title ?? "" });
  }

  if (!practiceDone && sessions.length === 0) {
    tasks.push({ kind: "practice" });
  }

  if (weekPlan === null) {
    tasks.push({ kind: "plan" });
  }

  const todaysQuiz = quizzes.find((q) => q.kind === "quiz" && q.status === "scheduled");
  if (todaysQuiz) {
    const lesson = lessons.find((l) => l.id === todaysQuiz.lessonId);
    tasks.push({ kind: "quiz", quizId: todaysQuiz.id, title: lesson?.title ?? "" });
  }

  const attemptedLessonIds = new Set(sessions.map((s) => s.lessonId));
  const nextLesson = lessons.find((l) => !attemptedLessonIds.has(l.id));
  if (nextLesson) {
    tasks.push({ kind: "lesson", lessonId: nextLesson.id, title: nextLesson.title });
  }

  if (tasks.length > 0) return tasks.slice(0, MAX_HOME_TASKS);

  const anyUnresolvedQuiz = quizzes.some((q) => q.kind === "quiz" && q.status === "scheduled");
  const anyUnfinishedSession = sessions.some((s) => s.finishedAt === null);
  if (!anyUnresolvedQuiz && !anyUnfinishedSession && sessions.length > 0) {
    return [{ kind: "finished" }];
  }

  return [{ kind: "free" }];
}

// 가장 먼저 할 일 한 가지 (D5 등에서 "오늘 수업이 남았나"만 볼 때 쓴다)
export function computeHomeTask(input: HomeInput): HomeTask {
  return computeHomeTasks(input)[0];
}
