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

  it("기본 문제도 쪽지시험처럼 시스템이 채점한 result를 가진다(아이가 채점하지 않음)", () => {
    const { basicQuiz, quiz } = mockCreateQuizzesForSession({ sessionId: "s3", lessonId: "l1" });
    for (const item of [...basicQuiz.items, ...quiz.items]) {
      expect(item.result).not.toBeNull();
      expect(item.result).not.toHaveProperty("mark");
    }
  });
});
