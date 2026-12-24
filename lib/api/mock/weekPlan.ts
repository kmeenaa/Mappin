import type { PlanItem, Quiz, WeekPlan } from "@/lib/types";
import { readJson, removeByPrefix, writeJson } from "@/lib/api/mock/storage";
import { mockNow, mockToday, toIsoDate } from "@/lib/api/mock/clock";
import { mockGetQuiz, mockSaveQuiz } from "@/lib/api/mock/quizzes";

function planKey(childId: string, weekStart: string) {
  return `mappin:plan:${childId}:${weekStart}`;
}

// 그 날짜가 속한 주의 월요일을 구한다.
export function weekStartFor(date: Date): string {
  const copy = new Date(date);
  const day = copy.getDay(); // 0=일요일 ... 6=토요일
  const diffToMonday = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diffToMonday);
  return toIsoDate(copy);
}

function weekDates(weekStart: string): string[] {
  const [year, month, dayNum] = weekStart.split("-").map(Number);
  const start = new Date(year, month - 1, dayNum);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    return toIsoDate(d);
  });
}

export function mockGetWeekPlan(childId: string): WeekPlan | null {
  const weekStart = weekStartFor(mockNow());
  return readJson<WeekPlan>(planKey(childId, weekStart));
}

// B1 상황 2: 쪽지시험은 미리 들어가 있고(L2), 아이는 새 수업과 쉬는 날을 놓는다.
export function mockCreateWeekPlan(childId: string, quizzes: Quiz[]): WeekPlan {
  const existing = mockGetWeekPlan(childId);
  if (existing) return existing;

  const weekStart = weekStartFor(mockNow());
  const days = new Set(weekDates(weekStart));
  const quizItems: PlanItem[] = quizzes
    .filter((q) => days.has(q.dueDate) && q.status !== "done")
    .map((q) => ({ kind: "quiz" as const, date: q.dueDate, quizId: q.id, done: q.status === "done" }));

  const plan: WeekPlan = { weekStart, plannedAt: mockNow().toISOString(), items: quizItems };
  writeJson(planKey(childId, weekStart), plan);
  return plan;
}

// L1 수업 놓기, L4 쉬는 날, L5 계획 바꾸기: 그 날의 수업/쉬는 날 칸을 채우거나 비운다.
// 자동으로 들어간 쪽지시험은 옮길 수 없고, 밀린 쪽지시험만 다시 놓을 수 있다 (docs/screens.md B4).
// 주 2번 수업은 권장일 뿐이라 개수는 막지 않는다. 한 날에 수업/쉬는 날 칸은 하나다.
export type PlanDayInput = { kind: "lesson"; lessonId: string } | { kind: "rest" } | { kind: "quiz"; quizId: string } | null;

export function mockSetPlanDay(childId: string, date: string, item: PlanDayInput): WeekPlan {
  const weekStart = weekStartFor(mockNow());
  if (!weekDates(weekStart).includes(date)) {
    throw new Error("이번 주가 아닌 날짜는 놓을 수 없어요");
  }
  const plan = mockGetWeekPlan(childId);
  if (!plan) throw new Error("이번 주 계획을 먼저 짜야 해요");

  // 그 날의 수업/쉬는 날 칸만 비운다. 쪽지시험 칸은 그대로 둔다.
  let items = plan.items.filter((p) => p.kind === "quiz" || p.date !== date);

  if (item?.kind === "quiz") {
    const quiz = mockGetQuiz(item.quizId);
    if (quiz.status === "done" || quiz.dueDate >= mockToday()) {
      throw new Error("쪽지시험 칸은 옮길 수 없어요");
    }
    mockSaveQuiz({ ...quiz, dueDate: date });
    items = [
      ...items.filter((p) => !(p.kind === "quiz" && p.quizId === item.quizId)),
      { kind: "quiz", date, quizId: item.quizId, done: false },
    ];
  } else if (item?.kind === "lesson") {
    // 같은 수업은 한 번만 놓는다. 다른 날에 있었다면 옮겨 온다.
    items = items.filter((p) => !(p.kind === "lesson" && p.lessonId === item.lessonId));
    items.push({ kind: "lesson", date, lessonId: item.lessonId, done: false });
  } else if (item?.kind === "rest") {
    items.push({ kind: "rest", date, approval: "pending" });
  }

  const updated: WeekPlan = { ...plan, items };
  writeJson(planKey(childId, weekStart), updated);
  return updated;
}

// E1 "쉬는 날 허락": 이번 주 계획의 쉬는 날을 허락하거나 거절한다.
export function mockSetRestApproval(childId: string, date: string, approval: "approved" | null): WeekPlan {
  const weekStart = weekStartFor(mockNow());
  const plan = mockGetWeekPlan(childId);
  if (!plan) throw new Error("이번 주 계획이 없어요");
  const items: PlanItem[] =
    approval === null
      ? plan.items.filter((p) => p.date !== date)
      : plan.items.map((p) => (p.date === date && p.kind === "rest" ? { ...p, approval } : p));
  const updated: WeekPlan = { ...plan, items };
  writeJson(planKey(childId, weekStart), updated);
  return updated;
}

// E1 "자료 삭제"/"탈퇴". 되돌릴 수 없다.
export function mockDeleteWeekPlansForChild(childId: string): void {
  removeByPrefix(`mappin:plan:${childId}:`);
}
