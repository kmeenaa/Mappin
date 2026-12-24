import { describe, expect, it } from "vitest";
import { api } from "@/lib/api";

describe("기본 문제 + 쪽지시험 API (mock, 전체 흐름)", () => {
  it("수업 끝 → 기본 문제 채점 → 쪽지시험 확인까지 계약을 지킨다", async () => {
    const session = await api.createSession({ childId: "c1", lessonId: "example-unit1-lesson1" });
    const { basicQuiz, quiz: quiz1 } = await api.finishSession(session.id);

    // 기본 문제 (kind=basic, roundNo=0)
    expect(basicQuiz).not.toBeNull();
    expect(basicQuiz!.kind).toBe("basic");
    expect(basicQuiz!.roundNo).toBe(0);

    const basic = await api.startQuiz(basicQuiz!.id);
    expect(basic.items).toHaveLength(3);
    for (const item of basic.items) {
      expect(item.result).toBeNull();
    }

    // 아이가 O/X로 채점
    for (const item of basic.items) {
      const result = await api.markQuizItem(item.itemId, "O");
      expect(result.mark).toBe("O");
      expect(result.state).toBeDefined();
    }

    const finishedBasic = await api.finishQuiz(basic.id);
    expect(finishedBasic.status).toBe("done");

    // 쪽지시험 (kind=quiz, roundNo=1)
    expect(quiz1.kind).toBe("quiz");
    expect(quiz1.roundNo).toBe(1);

    const quiz = await api.startQuiz(quiz1.id);
    expect(quiz.items).toHaveLength(5);
    // 쪽지시험은 처음부터 result가 있음
    for (const item of quiz.items) {
      expect(item.result).not.toBeNull();
    }

    // 틀린 문항 다시 설명
    const wrongItem = quiz.items.find((i) => i.result && !i.result.aiCorrect);
    if (wrongItem) {
      const updated = await api.reExplainQuizItem(wrongItem.itemId, {
        id: crypto.randomUUID(),
        kind: "reteach",
        input: "text",
        rawText: "다시 설명",
        correctedText: "다시 설명",
        confirmedText: "다시 설명",
        createdAt: new Date().toISOString(),
      });
      expect(updated.attemptNo).toBe(1);
    }

    const finishedQuiz = await api.finishQuiz(quiz.id);
    expect(finishedQuiz.status).toBe("done");

    const refetched = await api.getQuiz(finishedQuiz.id);
    expect(refetched.id).toBe(finishedQuiz.id);
  });
});
