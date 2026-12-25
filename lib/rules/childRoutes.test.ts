import { describe, expect, it } from "vitest";
import { routeForChild } from "@/lib/rules/childRoutes";
import type { Child } from "@/lib/types";

function baseChild(overrides: Partial<Child>): Child {
  return {
    id: "c1",
    nickname: "별빛",
    grade: 5,
    teacher: "boy",
    student: null,
    hasPin: true,
    welcomedAt: null,
    practiceDoneAt: null,
    voiceAllowed: false,
    friendsAllowed: false,
    ...overrides,
  };
}

describe("routeForChild", () => {
  it("처음 온 아이는 A8로, A8을 마치면 홈으로 간다 (튜토리얼은 홈의 오늘 할 일에서 시작)", () => {
    expect(routeForChild(baseChild({}))).toBe("/welcome");
    expect(
      routeForChild(
        baseChild({
          welcomedAt: "2026-01-01T00:00:00Z",
          student: { animal: "bear", name: "별이" },
          practiceDoneAt: null,
        }),
      ),
    ).toBe("/home");
  });

  it("튜토리얼까지 본 아이도 홈으로", () => {
    expect(
      routeForChild(
        baseChild({
          welcomedAt: "2026-01-01T00:00:00Z",
          student: { animal: "bear", name: "별이" },
          practiceDoneAt: "2026-01-01T00:00:00Z",
        }),
      ),
    ).toBe("/home");
  });
});
