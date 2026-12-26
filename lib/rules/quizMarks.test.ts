import { describe, expect, it } from "vitest";
import { isCorrectButConfused, isMarkedCorrect } from "@/lib/rules/quizMarks";
import type { AIState, QuizResult } from "@/lib/types";

function result(state: AIState, aiCorrect: boolean): QuizResult {
  return { attemptNo: 0, aiCorrect, state, evidence: [], aiLine: null, canReExplain: true, reExplainsLeft: 2, correctAnswer: null, answerReason: null };
}

describe("quizMarks", () => {
  it("맞음은 O", () => expect(isMarkedCorrect(result("correct", true))).toBe(true));
  it("답은 맞지만 헷갈림도 O이고, 맞았지만 헷갈린다고 알린다", () => {
    expect(isMarkedCorrect(result("confused", true))).toBe(true);
    expect(isCorrectButConfused(result("confused", true))).toBe(true);
  });
  it("틀림, 모름, 잊음, 답이 틀린 헷갈림은 X", () => {
    for (const [state, ok] of [["wrong", false], ["unknown", false], ["forgotten", false], ["confused", false]] as const) {
      expect(isMarkedCorrect(result(state, ok))).toBe(false);
    }
  });
  it("결과가 없으면 O가 아니다", () => expect(isMarkedCorrect(null)).toBe(false));
});
