import { describe, expect, it } from "vitest";
import { mockCreateQuizzesForSession, mockGetQuizzesForSession } from "@/lib/api/mock/quizzes";

describe("mock quizzes", () => {
  it("creates basic quiz (round 0) and quiz (round 1)", () => {
    const { basicQuiz, quiz } = mockCreateQuizzesForSession({ sessionId: "s1", lessonId: "l1" });
    expect(basicQuiz.roundNo).toBe(0);
    expect(basicQuiz.kind).toBe("basic");
    expect(basicQuiz.status).toBe("scheduled");
    expect(basicQuiz.items).toHaveLength(3);

    expect(quiz.roundNo).toBe(1);
    expect(quiz.kind).toBe("quiz");
    expect(quiz.status).toBe("scheduled");
    expect(quiz.items).toHaveLength(5);

    const dayMs = 24 * 60 * 60 * 1000;
    const diff = new Date(quiz.dueDate).getTime() - new Date(basicQuiz.dueDate).getTime();
    expect(Math.round(diff / dayMs)).toBe(1);
  });

  it("does not create duplicate quizzes for the same session (refresh safety)", () => {
    const first = mockCreateQuizzesForSession({ sessionId: "s2", lessonId: "l1" });
    const second = mockCreateQuizzesForSession({ sessionId: "s2", lessonId: "l1" });
    expect(second).toEqual(first);
    expect(mockGetQuizzesForSession("s2")).toHaveLength(2);
  });

  it("basic quiz items have no result, quiz items have result", () => {
    const { basicQuiz, quiz } = mockCreateQuizzesForSession({ sessionId: "s3", lessonId: "l1" });
    for (const item of basicQuiz.items) {
      expect(item.result).toBeNull();
    }
    for (const item of quiz.items) {
      if (item.canHint) {
        expect(item.result).not.toBeNull();
      }
    }
  });
});
