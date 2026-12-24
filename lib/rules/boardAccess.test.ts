import { describe, expect, it } from "vitest";
import { isBoardLocked } from "@/lib/rules/boardAccess";
import type { Quiz } from "@/lib/types";

function baseQuiz(overrides: Partial<Quiz>): Quiz {
  return {
    id: "q1",
    lessonId: "l1",
    sessionId: "s1",
    roundNo: 1,
    kind: "quiz",
    dueDate: "2026-01-01",
    status: "in_progress",
    followup: null,
    items: [],
    ...overrides,
  };
}

describe("isBoardLocked", () => {
  it("진행 중이면 잠긴다", () => {
    expect(isBoardLocked("s1", [baseQuiz({ status: "in_progress" })])).toBe(true);
  });
  it("예약 중이거나 끝났으면 잠기지 않는다", () => {
    expect(isBoardLocked("s1", [baseQuiz({ status: "scheduled" })])).toBe(false);
    expect(isBoardLocked("s1", [baseQuiz({ status: "done" })])).toBe(false);
  });
  it("다른 세션의 쪽지시험은 영향을 주지 않는다", () => {
    expect(isBoardLocked("s1", [baseQuiz({ sessionId: "s2", status: "in_progress" })])).toBe(false);
  });
});
