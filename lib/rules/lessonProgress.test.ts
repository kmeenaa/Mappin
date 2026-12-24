import { describe, expect, it } from "vitest";
import { computeLessonProgress } from "@/lib/rules/lessonProgress";
import type { LessonPublic, Quiz, QuizItem, QuizResult, Session } from "@/lib/types";

const lesson: LessonPublic = {
  id: "l1",
  unitTitle: "단원",
  title: "1차시",
  todayQuestion: "질문",
  recallQuestions: [],
};

function baseSession(overrides: Partial<Session>): Session {
  return {
    id: "s1",
    childId: "c1",
    lessonId: "l1",
    step: "done",
    board: { cards: [], boxes: [], lines: [] },
    coverage: null,
    utterances: [],
    stepTimes: [],
    finishedAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeResult(state: QuizResult["state"]): QuizResult {
  return {
    attemptNo: 0,
    mark: null,
    aiCorrect: state === "correct",
    markCorrect: null,
    state,
    evidence: [],
    aiLine: null,
    canReExplain: false,
    reExplainsLeft: 0,
    correctAnswer: null,
    answerReason: null,
  };
}

function baseItem(overrides: Partial<QuizItem> & { itemId: string }): QuizItem {
  return {
    position: 1,
    prompt: "질문",
    qtype: "multiple_choice",
    choices: { "1": "A", "2": "B" },
    attemptNo: 0,
    aiAnswer: "1",
    aiReason: "이유",
    result: null,
    hints: [],
    canHint: false,
    hintSteps: 1,
    ...overrides,
  };
}

function baseQuiz(overrides: Partial<Quiz>): Quiz {
  return {
    id: "q1",
    lessonId: "l1",
    sessionId: "s1",
    roundNo: 1,
    kind: "quiz",
    dueDate: "2026-01-02",
    status: "done",
    followup: null,
    items: [],
    ...overrides,
  };
}

describe("computeLessonProgress", () => {
  it("세션이 없으면 미시작", () => {
    const [p] = computeLessonProgress({ lessons: [lesson], sessions: [], quizzes: [] });
    expect(p.status).toBe("notStarted");
  });

  it("세션은 있고 쪽지시험이 없으면 수업 완료", () => {
    const [p] = computeLessonProgress({ lessons: [lesson], sessions: [baseSession({})], quizzes: [] });
    expect(p.status).toBe("lessonDone");
  });

  it("1일 쪽지시험이 있으면 복습 중", () => {
    const [p] = computeLessonProgress({
      lessons: [lesson],
      sessions: [baseSession({})],
      quizzes: [baseQuiz({ roundNo: 1 })],
    });
    expect(p.status).toBe("reviewing");
  });

  it("30일(3회차) 쪽지시험까지 통과하면 복습 완료", () => {
    const [p] = computeLessonProgress({
      lessons: [lesson],
      sessions: [baseSession({})],
      quizzes: [baseQuiz({ roundNo: 1 }), baseQuiz({ roundNo: 2 }), baseQuiz({ roundNo: 3, status: "done" })],
    });
    expect(p.status).toBe("reviewDone");
  });

  it("문항 결과를 맞음/틀림/모름/잊음으로 센다", () => {
    const quiz = baseQuiz({
      items: [
        baseItem({ itemId: "i1", result: makeResult("correct") }),
        baseItem({ itemId: "i2", result: makeResult("confused") }),
        baseItem({ itemId: "i3", result: makeResult("unknown") }),
        baseItem({ itemId: "i4", result: makeResult("forgotten") }),
      ],
    });
    const [p] = computeLessonProgress({ lessons: [lesson], sessions: [baseSession({})], quizzes: [quiz] });
    expect(p.quizzes[0].results).toEqual({ correct: 1, wrong: 1, forgot: 1, unknown: 1 });
  });

  it("채점 전(result null)이면 results가 null", () => {
    const quiz = baseQuiz({ items: [baseItem({ itemId: "i1", result: null })] });
    const [p] = computeLessonProgress({ lessons: [lesson], sessions: [baseSession({})], quizzes: [quiz] });
    expect(p.quizzes[0].results).toBeNull();
  });
});
