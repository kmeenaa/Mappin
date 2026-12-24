import { describe, expect, it } from "vitest";
import { computeLessonStatus, inProgressSessionFor } from "@/lib/rules/lessonStatus";
import type { Session } from "@/lib/types";

function baseSession(overrides: Partial<Session>): Session {
  return {
    id: "s1",
    childId: "c1",
    lessonId: "l1",
    step: "board",
    board: { cards: [], boxes: [], lines: [] },
    coverage: null,
    utterances: [],
    stepTimes: [],
    finishedAt: null,
    ...overrides,
  };
}

describe("computeLessonStatus", () => {
  it("세션이 없으면 아직", () => {
    expect(computeLessonStatus("l1", [])).toBe("notStarted");
  });

  it("끝나지 않은 세션이 있으면 하는 중", () => {
    expect(computeLessonStatus("l1", [baseSession({})])).toBe("inProgress");
  });

  it("끝난 세션만 있으면 끝남", () => {
    expect(computeLessonStatus("l1", [baseSession({ finishedAt: "2026-01-01T00:00:00Z", step: "check" })])).toBe(
      "done",
    );
  });

  it("inProgressSessionFor는 끝나지 않은 세션을 찾는다", () => {
    const session = baseSession({});
    expect(inProgressSessionFor("l1", [session])).toEqual(session);
    expect(inProgressSessionFor("l2", [session])).toBeNull();
  });
});
