import { describe, expect, it } from "vitest";
import { mockCreateSession } from "@/lib/api/mock/sessions";
import { mockCreateQuizzesForSession } from "@/lib/api/mock/quizzes";
import {
  mockFinishQuiz,
  mockReExplainQuizItem,
  mockStartQuiz,
} from "@/lib/api/mock/quizFlow";
import type { Utterance } from "@/lib/types";

function setup() {
  const session = mockCreateSession({ childId: "c1", lessonId: "example-unit1-lesson1" });
  const { basicQuiz, quiz } = mockCreateQuizzesForSession({ sessionId: session.id, lessonId: session.lessonId });
  return { session, basicQuiz, quiz };
}

function reExplainUtterance(): Utterance {
  return {
    id: crypto.randomUUID(),
    kind: "reteach",
    input: "text",
    rawText: "다시 설명할게요",
    correctedText: "다시 설명할게요",
    confirmedText: "다시 설명할게요",
    createdAt: new Date().toISOString(),
  };
}

describe("기본 문제 흐름 (C5, kind=basic)", () => {
  it("기본 문제 3문항: 시작할 때 시스템이 채점한 result가 있다", () => {
    const { basicQuiz } = setup();
    const quiz = mockStartQuiz(basicQuiz.id);
    expect(quiz.items).toHaveLength(3);
    expect(quiz.status).toBe("in_progress");

    for (const item of quiz.items) {
      expect(item.result).not.toBeNull();
      expect(item.result).not.toHaveProperty("mark");
      expect(item.result).not.toHaveProperty("markCorrect");
    }
  });

  it("기본 문제도 언제든 끝낼 수 있다", () => {
    const { basicQuiz } = setup();
    const quiz = mockStartQuiz(basicQuiz.id);
    const finished = mockFinishQuiz(quiz.id);
    expect(finished.status).toBe("done");
  });

  it("틀린 기본 문제를 다시 설명하면 새 풀이도 바로 채점된다", () => {
    const { basicQuiz } = setup();
    const quiz = mockStartQuiz(basicQuiz.id);
    const wrongItem = quiz.items.find((i) => i.result && !i.result.aiCorrect)!;
    expect(wrongItem).toBeDefined();

    const { item: updated } = mockReExplainQuizItem(wrongItem.itemId, reExplainUtterance());
    expect(updated.attemptNo).toBe(1);
    expect(updated.result).not.toBeNull();
  });
});

describe("쪽지시험 흐름 (D1~D5, kind=quiz)", () => {
  it("1회차: items에 result가 처음부터 있음 (pre-graded)", () => {
    const { quiz: quiz1 } = setup();
    const quiz = mockStartQuiz(quiz1.id);
    expect(quiz.items).toHaveLength(5);

    const wrongItems = quiz.items.filter((i) => i.result && !i.result.aiCorrect);
    expect(wrongItems.length).toBeGreaterThan(0);

    const correctItems = quiz.items.filter((i) => i.result?.aiCorrect);
    expect(correctItems.length).toBeGreaterThan(0);
  });

  it("틀린 문항을 다시 설명하면 새 풀이도 바로 채점됨", () => {
    const { quiz: quiz1 } = setup();
    const quiz = mockStartQuiz(quiz1.id);
    const wrongItem = quiz.items.find((i) => i.result && !i.result.aiCorrect)!;
    expect(wrongItem).toBeDefined();

    const { item: updated } = mockReExplainQuizItem(wrongItem.itemId, reExplainUtterance());
    expect(updated.attemptNo).toBe(1);
    // 쪽지시험: 새 풀이도 바로 result가 있음
    expect(updated.result).not.toBeNull();
  });

  it("쪽지시험은 언제든 끝낼 수 있다", () => {
    const { quiz: quiz1 } = setup();
    const quiz = mockStartQuiz(quiz1.id);
    const finished = mockFinishQuiz(quiz.id);
    expect(finished.status).toBe("done");
  });
});
