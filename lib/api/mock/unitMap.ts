import type { Forest, ForestUnit, LessonNode, Quiz, Session, TreeStage, UnitMap } from "@/lib/types";
import { treeStageFor } from "@/lib/rules/treeStage";
import { mockLessons, mockUnits, mockUnitSummaries } from "@/lib/api/mock/fixtures";
import { mockToday, toIsoDate } from "@/lib/api/mock/clock";

// B1 단원 숲: 차시마다 나무 한 그루가 자란다. 단계 규칙은 lib/rules/treeStage.ts.
// 새로고침해도 두 번 자라지 않도록 단계는 저장된 수업과 쪽지시험에서 매번 계산한다.
function treeForLesson(lessonId: string, sessions: Session[], quizzes: Quiz[]): TreeStage {
  const session = sessions.find((s) => s.lessonId === lessonId);
  const passedRounds = quizzes
    .filter((q) => q.lessonId === lessonId && q.kind === "quiz" && q.status === "done")
    .map((q) => q.roundNo);
  return treeStageFor({ lessonFinished: Boolean(session?.finishedAt), passedRounds });
}

// 오늘 수업을 마쳐서 새싹이 돋았는가. (쪽지시험 통과 날짜는 아직 저장하지 않아 새싹만 본다)
function sproutedToday(lessonId: string, sessions: Session[]): boolean {
  const finishedAt = sessions.find((s) => s.lessonId === lessonId)?.finishedAt;
  return finishedAt ? toIsoDate(new Date(finishedAt)) === mockToday() : false;
}

// B1 숲: 과목 하나의 길. 열린 단원은 나무를 계산하고, 잠긴 단원은 빈 땅으로 둔다.
export function mockGetForest(
  childId: string,
  input: { sessions: Session[]; quizzes: Quiz[]; practiceDone: boolean; subject: string; semester: "5-1" | "5-2" },
): Forest {
  // 지금은 과학만 있다. 다른 과목은 단원이 없다.
  const summaries = input.subject === "science" ? mockUnitSummaries : [];
  const units: ForestUnit[] = [...summaries]
    .sort((a, b) => a.semester.localeCompare(b.semester) || a.order - b.order)
    .map((u) => {
      const nodes = u.ready ? mockGetUnitMap(childId, u.id, input).nodes : [];
      return { unitId: u.id, order: u.order, title: u.title, semester: u.semester, locked: !u.ready, treeType: "forest", nodes };
    });
  return {
    subject: input.subject,
    semester: input.semester,
    practiceDone: input.practiceDone,
    units,
    focusLessonId: focusLessonFor(units.flatMap((u) => u.nodes)),
  };
}

// 처음 스크롤할 차시: 오늘 쪽지시험이 있는 차시, 없으면 아직 안 한 첫 차시, 모두 했으면 마지막 차시.
export function focusLessonFor(nodes: LessonNode[]): string | null {
  const today = mockToday();
  const quizToday = nodes.find((n) => n.dueQuizId !== null || n.nextQuizDate === today);
  if (quizToday) return quizToday.lessonId;
  const next = nodes.find((n) => n.tree === "none");
  if (next) return next.lessonId;
  return nodes[nodes.length - 1]?.lessonId ?? null;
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
      tree: treeForLesson(lesson.id, input.sessions, input.quizzes),
      grewToday: sproutedToday(lesson.id, input.sessions),
      nextQuizDate: nextQuiz?.dueDate ?? null,
      dueQuizId: dueQuiz?.id ?? null,
    };
  });
  return {
    unitId: unit?.id ?? unitId,
    title: unit?.title ?? "",
    semester: "5-1",
    treeType: "forest",
    practiceDone: input.practiceDone,
    nodes,
  };
}
