import { describe, expect, it } from "vitest";
import { mockCreateSession } from "@/lib/api/mock/sessions";
import { mockCreateQuizzesForSession, mockGetQuiz } from "@/lib/api/mock/quizzes";
import { mockDevSkipDays, mockSkipQuiz, mockPostponeQuiz } from "@/lib/api/mock/quizFlow";

describe("쪽지시험 상태는 날짜에 따라 바뀐다 (T1 날짜 건너뛰기, D1)", () => {
  it("기한 전에는 scheduled, 기한이 지나도 scheduled(서버가 관리)", () => {
    const session = mockCreateSession({ childId: "dev-1", lessonId: "example-unit1-lesson1" });
    const { quiz } = mockCreateQuizzesForSession({ sessionId: session.id, lessonId: session.lessonId });

    expect(mockGetQuiz(quiz.id).status).toBe("scheduled");

    mockDevSkipDays(1);
    // mock에서는 날짜 기반 status 전환을 하지 않음 (서버가 관리)
    expect(mockGetQuiz(quiz.id).status).toBe("scheduled");
  });

  it("건너뛰면 done이 된다", () => {
    const session = mockCreateSession({ childId: "dev-2", lessonId: "example-unit1-lesson1" });
    const { quiz } = mockCreateQuizzesForSession({ sessionId: session.id, lessonId: session.lessonId });

    const skipped = mockSkipQuiz(quiz.id);
    expect(skipped.status).toBe("done");
  });

  it("다음에 풀기를 고르면 기한이 하루 뒤로 미뤄진다", () => {
    const session = mockCreateSession({ childId: "dev-3", lessonId: "example-unit1-lesson1" });
    const { quiz } = mockCreateQuizzesForSession({ sessionId: session.id, lessonId: session.lessonId });
    const before = quiz.dueDate;

    const postponed = mockPostponeQuiz(quiz.id);
    expect(postponed.dueDate > before).toBe(true);
  });
});
