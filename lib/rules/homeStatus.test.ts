import { describe, expect, it } from "vitest";
import { computeHomeTask, computeHomeTasks } from "@/lib/rules/homeStatus";
import type { LessonPublic, Quiz, Session, WeekPlan } from "@/lib/types";

const plannedWeek: WeekPlan = { weekStart: "2026-01-05", plannedAt: "2026-01-05T00:00:00Z", items: [] };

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
    step: "board",
    board: { cards: [], boxes: [], lines: [] },
    coverage: null,
    utterances: [],
    stepTimes: [],
    finishedAt: null,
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
    dueDate: "2026-01-01",
    status: "scheduled",
    followup: null,
    items: [],
    ...overrides,
  };
}

describe("computeHomeTask (B0의 여덟 상황)", () => {
  it("1. 하던 수업이 있으면 이어서 하기", () => {
    const task = computeHomeTask({ sessions: [baseSession({})], quizzes: [], lessons: [lesson], weekPlan: plannedWeek });
    expect(task).toEqual({ kind: "resume", target: "session", id: "s1", title: "1차시" });
  });

  it("수업 직후의 확인 문제는 쪽지시험이 아니라 확인 문제 화면으로 이어 간다", () => {
    const task = computeHomeTask({
      sessions: [baseSession({ finishedAt: "2026-12-26T09:00:00.000Z" })],
      quizzes: [baseQuiz({ kind: "basic", roundNo: 0, status: "scheduled" })],
      lessons: [lesson],
      weekPlan: plannedWeek,
    });
    expect(task).toEqual({ kind: "resume", target: "check", id: "s1", title: "1차시" });
  });

  it("1. 하던 쪽지시험이 있으면 이어서 하기", () => {
    const task = computeHomeTask({ sessions: [], quizzes: [baseQuiz({ status: "in_progress" })], lessons: [lesson], weekPlan: plannedWeek });
    expect(task).toEqual({ kind: "resume", target: "quiz", id: "q1", title: "1차시" });
  });

  it("연습 수업(A9)을 아직 안 봤고 수업 기록도 없으면 연습 수업으로", () => {
    const task = computeHomeTask({
      sessions: [],
      quizzes: [],
      lessons: [lesson],
      weekPlan: plannedWeek,
      practiceDone: false,
    });
    expect(task).toEqual({ kind: "practice" });
  });

  it("2. 이번 주 계획이 없으면 계획을 짜자고 한다", () => {
    const task = computeHomeTask({ sessions: [], quizzes: [], lessons: [lesson], weekPlan: null });
    expect(task).toEqual({ kind: "plan" });
  });

  it("4. 오늘 볼 쪽지시험이 있으면 알린다", () => {
    const task = computeHomeTask({ sessions: [], quizzes: [baseQuiz({ status: "scheduled" })], lessons: [lesson], weekPlan: plannedWeek });
    expect(task).toEqual({ kind: "quiz", quizId: "q1", title: "1차시" });
  });

  it("5. 아직 하지 않은 차시가 있으면 오늘의 수업", () => {
    const task = computeHomeTask({ sessions: [], quizzes: [], lessons: [lesson], weekPlan: plannedWeek });
    expect(task).toEqual({ kind: "lesson", lessonId: "l1", title: "1차시" });
  });

  it("6. 모든 차시를 끝내고 남은 쪽지시험이 없으면 '오늘 수업 끝'", () => {
    const task = computeHomeTask({
      sessions: [baseSession({ step: "done", finishedAt: "2026-01-01T00:00:00Z" })],
      quizzes: [baseQuiz({ status: "done" })],
      lessons: [lesson],
      weekPlan: plannedWeek,
    });
    expect(task).toEqual({ kind: "finished" });
  });

  it("7. 아무것도 없으면 free", () => {
    const task = computeHomeTask({ sessions: [], quizzes: [], lessons: [], weekPlan: plannedWeek });
    expect(task).toEqual({ kind: "free" });
  });

  it("할 일이 여럿이면 표의 순서대로 최대 2개만 돌려준다", () => {
    const tasks = computeHomeTasks({
      sessions: [],
      quizzes: [],
      lessons: [lesson],
      weekPlan: null,
      practiceDone: false,
    });
    expect(tasks.map((t) => t.kind)).toEqual(["practice", "plan"]);
  });

  it("계획이 없어도 오늘의 수업이 있으면 계획 카드와 함께 보여 준다", () => {
    const tasks = computeHomeTasks({ sessions: [], quizzes: [], lessons: [lesson], weekPlan: null });
    expect(tasks.map((t) => t.kind)).toEqual(["plan", "lesson"]);
  });

  it("할 일이 하나뿐이면 한 장만 돌려준다", () => {
    const tasks = computeHomeTasks({ sessions: [], quizzes: [], lessons: [lesson], weekPlan: plannedWeek });
    expect(tasks.map((t) => t.kind)).toEqual(["lesson"]);
  });
});
