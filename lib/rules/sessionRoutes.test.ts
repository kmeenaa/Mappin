import { describe, expect, it } from "vitest";
import { isEarlierStep, routeForStep } from "@/lib/rules/sessionRoutes";

describe("routeForStep", () => {
  it("maps each step to its screen", () => {
    expect(routeForStep("keywords", "s1")).toBe("/session/s1/keywords");
    expect(routeForStep("board", "s1")).toBe("/session/s1/board");
    expect(routeForStep("explain", "s1")).toBe("/session/s1/explain");
    expect(routeForStep("check", "s1")).toBe("/session/s1/check");
  });

  it("sends question (C4) to its own screen", () => {
    expect(routeForStep("question", "s1")).toBe("/session/s1/question");
  });
});

describe("isEarlierStep", () => {
  it("앞 단계인지 비교한다", () => {
    expect(isEarlierStep("keywords", "board")).toBe(true);
    expect(isEarlierStep("question", "board")).toBe(false);
    expect(isEarlierStep("board", "board")).toBe(false);
  });
});
