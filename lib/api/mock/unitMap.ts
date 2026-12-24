import type { Bloom, LessonNode, Quiz, Session, UnitMap } from "@/lib/types";
import { mockLessons, mockUnits } from "@/lib/api/mock/fixtures";
import { mockToday } from "@/lib/api/mock/clock";

// B1 단원 지도: 차시마다 꽃이 자란다. 프로토타입 범위는 꽃 단계 계산 규칙이 아직 정해지지 않아
// 수업/쪽지시험 진행 상태만으로 단순하게 어림한다 (구현 순서 6에서 실제 규칙으로 다시 다듬는다).
function bloomForLesson(lessonId: string, sessions: Session[], quizzes: Quiz[]): Bloom {
  const session = sessions.find((s) => s.lessonId === lessonId);
  const lessonQuizzes = quizzes.filter((q) => q.lessonId === lessonId);
  const passedCount = lessonQuizzes.filter((q) => q.status === "done").length;
  if (passedCount >= 3) return "full";
  if (passedCount >= 1) return "half";
  if (session?.finishedAt) return "bud";
  if (session) return "sprout";
  return "none";
}

export function mockGetUnitMap(
  childId: string,
  unitId: string,
  input: { sessions: Session[]; quizzes: Quiz[]; practiceDone: boolean },
): UnitMap {
  void childId;
  const unit = mockUnits.find((u) => u.id === unitId) ?? mockUnits[0];
  const lessons = mockLessons.filter((l) => unit && l.unitTitle === unit.title);
  const nodes: LessonNode[] = lessons.map((lesson, index) => {
    const lessonQuizzes = input.quizzes.filter((q) => q.lessonId === lesson.id);
    const nextQuiz = lessonQuizzes
      .filter((q) => q.status === "scheduled")
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
    const dueQuiz = lessonQuizzes
      .filter((q) => q.kind === "quiz" && q.status !== "done" && q.dueDate <= mockToday())
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
    return {
      lessonId: lesson.id,
      order: index + 1,
      title: lesson.title,
      bloom: bloomForLesson(lesson.id, input.sessions, input.quizzes),
      nextQuizDate: nextQuiz?.dueDate ?? null,
      dueQuizId: dueQuiz?.id ?? null,
    };
  });
  return {
    unitId: unit?.id ?? unitId,
    title: unit?.title ?? "",
    semester: "5-1",
    flowerType: "tulip",
    practiceDone: input.practiceDone,
    nodes,
  };
}
