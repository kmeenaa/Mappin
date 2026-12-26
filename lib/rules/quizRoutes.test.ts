import { describe, expect, it } from "vitest";
import { nextReteachItem, routeForQuiz } from "@/lib/rules/quizRoutes";
import type { AIState, Quiz, QuizItem } from "@/lib/types";

function baseQuiz(overrides: Partial<Quiz>): Quiz {
  return {
    id: "q1",
    lessonId: "l1",
    sessionId: "s1",
    roundNo: 1,
    kind: "quiz",
    dueDate: "2026-01-01",
    status: "scheduled",
    followup: null,
    items: [],
    ...overrides,
  };
}

describe("routeForQuiz", () => {
  it("scheduled → /quiz/q1 (시작 화면)", () => {
    expect(routeForQuiz(baseQuiz({ status: "scheduled" }))).toBe("/quiz/q1");
  });
  it("in_progress → /quiz/q1/solve (풀이 화면)", () => {
    expect(routeForQuiz(baseQuiz({ status: "in_progress" }))).toBe("/quiz/q1/solve");
  });
  it("done → /quiz/q1/done (결과 화면)", () => {
    expect(routeForQuiz(baseQuiz({ status: "done" }))).toBe("/quiz/q1/done");
  });
});

describe("nextReteachItem", () => {
  const item = (itemId: string, state: AIState, reExplainsLeft: number) =>
    ({ itemId, result: { state, reExplainsLeft } }) as QuizItem;
  const next = (items: QuizItem[], current?: string) => nextReteachItem(baseQuiz({ items }), current)?.itemId ?? null;

  it("기회를 다 쓴 문제는 건너뛰고 기회가 남은 문제를 고른다", () => {
    expect(next([item("1", "unknown", 0), item("3", "correct", 0), item("5", "wrong", 2)])).toBe("5");
  });
  it("틀린 문제가 남아도 기회를 모두 썼으면 없다", () => {
    expect(next([item("1", "unknown", 0), item("2", "wrong", 0), item("3", "correct", 0)])).toBeNull();
  });
  it("지금 문제의 뒤를 먼저 찾고, 없으면 앞에서 찾는다", () => {
    const items = [item("1", "confused", 1), item("2", "wrong", 0), item("3", "forgotten", 2)];
    expect(next(items, "2")).toBe("3");
    expect(next(items, "3")).toBe("1");
  });
});
