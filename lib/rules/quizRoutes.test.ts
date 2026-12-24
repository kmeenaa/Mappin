import { describe, expect, it } from "vitest";
import { routeForQuiz } from "@/lib/rules/quizRoutes";
import type { Quiz } from "@/lib/types";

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
