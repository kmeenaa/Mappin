// 실제 백엔드에 연결한 API. 계정과 아이 프로필(backend/account.ts), 수업, 쪽지시험은 백엔드를 쓰고,
// 백엔드에 아직 없는 것(휴대폰 확인, 이번 주 계획, 화단, 읽은 편지)은 가짜 API를 그대로 쓴다.
// 나무, 홈 마을, 편지 조건은 서버의 수업과 시험 기록으로 계산한다.

import { z } from "zod";
import type { ApiClient } from "@/lib/api/client";
import type { LessonPublic, Quiz, Session } from "@/lib/types";
import { accountApi, readChild } from "@/lib/api/backend/account";
import { saveStep, stepOf } from "@/lib/api/backend/links";
import { currentChildId } from "@/lib/api/backend/login";
import { toBackendBoard, toBoardSaveResult, toQuiz, toQuizItem, toQuizSummary, toSession } from "@/lib/api/backend/mappers";
import { get, ServerError, write } from "@/lib/api/backend/request";
import {
  boardSavedSchema,
  explanationSchema,
  heardSchema,
  hintSchema,
  homeSchema,
  lessonSchema,
  quizFinishedSchema,
  quizItemSchema,
  quizSchema,
  quizSummarySchema,
  scheduledQuizSchema,
  sessionDetailSchema,
  sessionFinishedSchema,
  sessionSchema,
  studentSchema,
  type BackendHome,
  type BackendLesson,
  type BackendQuizSummary,
} from "@/lib/api/backend/schemas";
import { mockApi } from "@/lib/api/mock";
import { mockSyncToday } from "@/lib/api/mock/clock";
import { mockLessons } from "@/lib/api/mock/fixtures";
import { mockGetForest, mockGetUnitMap } from "@/lib/api/mock/unitMap";
import { lettersFor, villageFor, type LearningRecords } from "@/lib/api/mock/village";
import { mockCreateWeekPlan, mockGetWeekPlan } from "@/lib/api/mock/weekPlan";
import { toUtteranceBody } from "@/lib/api/utteranceBody";
import { computeHomeTasks } from "@/lib/rules/homeStatus";
import { lessonOrder } from "@/lib/rules/planView";

const anything = z.unknown();

// --- 아이: 화면의 아이 id는 백엔드 학생 번호를 글자로 바꾼 것이다 ---

function currentChild(): string {
  const childId = currentChildId();
  if (!childId) throw new Error("먼저 아이를 골라 주세요");
  return childId;
}

async function readHome(childId: string): Promise<BackendHome> {
  const home = await get(`/students/${encodeURIComponent(childId)}/home`, homeSchema);
  mockSyncToday(home.today);
  return home;
}

async function readQuizzes(childId: string): Promise<BackendQuizSummary[]> {
  return get(`/students/${encodeURIComponent(childId)}/quizzes`, z.array(quizSummarySchema));
}

// --- 화면의 차시 ↔ 백엔드 차시 ---
// id가 서로 달라서(lesson-2-1과 C2) 단원 이름과 차시 번호로 짝을 찾는다.

type LessonKey = Pick<BackendLesson, "id" | "unit_name" | "lesson_no">;

function isSameLesson(lesson: LessonPublic, other: LessonKey): boolean {
  return lesson.unitTitle === other.unit_name && lessonOrder(lesson.title) === other.lesson_no;
}

function screenLessonId(other: LessonKey): string {
  return mockLessons.find((lesson) => isSameLesson(lesson, other))?.id ?? other.id;
}

const lessonCache = new Map<string, Promise<BackendLesson>>();

function readLesson(backendId: string): Promise<BackendLesson> {
  let lesson = lessonCache.get(backendId);
  if (!lesson) {
    lesson = get(`/lessons/${encodeURIComponent(backendId)}`, lessonSchema);
    lesson.catch(() => lessonCache.delete(backendId));
    lessonCache.set(backendId, lesson);
  }
  return lesson;
}

async function screenLessonIdOf(backendId: string): Promise<string> {
  return screenLessonId(await readLesson(backendId));
}

// --- 읽기 ---

// 수업 번호 → 백엔드 차시. 말할 때마다 수업을 다시 읽지 않으려고 적어 둔다.
const lessonOfSession = new Map<string, string>();

async function readSession(id: string): Promise<Session> {
  const detail = await get(`/sessions/${encodeURIComponent(id)}`, sessionDetailSchema);
  lessonOfSession.set(id, detail.session.lesson_id);
  return toSession(detail, {
    childId: String(detail.session.student_id),
    lessonId: await screenLessonIdOf(detail.session.lesson_id),
    step: stepOf(id),
  });
}

async function readQuiz(id: string): Promise<Quiz> {
  const quiz = await get(`/quizzes/${encodeURIComponent(id)}`, quizSchema);
  return toQuiz(quiz, await screenLessonIdOf(quiz.lesson_id));
}

function toQuizSummaries(quizzes: BackendQuizSummary[]): Promise<Quiz[]> {
  return Promise.all(quizzes.map(async (quiz) => toQuizSummary(quiz, await screenLessonIdOf(quiz.lesson_id))));
}

// 수업을 마친 날. 홈 응답에는 없어서, 마친 날로 잡히는 기본 문제(0회차)의 날짜를 쓴다.
// 기본 문제가 없으면 1회차가 수업 다음 날이므로 그 전날로 본다.
function finishedDay(sessionId: number, quizzes: BackendQuizSummary[]): string | null {
  const own = quizzes.filter((quiz) => quiz.session_id === sessionId);
  const basic = own.find((quiz) => quiz.kind === "basic");
  if (basic) return basic.due_date;
  const first = own.find((quiz) => quiz.round_no === 1);
  return first ? addDays(first.due_date, -1) : null;
}

// 홈과 숲은 어느 차시를 시작했고 언제 끝냈는지만 본다. 수업을 하나씩 불러오지 않고 홈 응답으로 만든다.
function sessionsFromHome(childId: string, home: BackendHome, quizzes: BackendQuizSummary[] = []): Session[] {
  return home.lessons.flatMap((lesson) =>
    lesson.session_id === null
      ? []
      : [
          {
            id: String(lesson.session_id),
            childId,
            lessonId: screenLessonId(lesson),
            step: "keywords" as const,
            board: { cards: [], boxes: [], lines: [] },
            coverage: null,
            utterances: [],
            stepTimes: [],
            finishedAt: lesson.status === "done" ? `${finishedDay(lesson.session_id, quizzes) ?? home.today}T00:00:00` : null,
          },
        ],
  );
}

function addDays(date: string, days: number): string {
  const moved = new Date(`${date}T00:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

// 나무를 계산할 서버의 기록
async function readRecords(childId: string): Promise<LearningRecords> {
  const [home, quizzes, child] = await Promise.all([readHome(childId), readQuizzes(childId), readChild(childId)]);
  return {
    sessions: sessionsFromHome(childId, home, quizzes),
    // 건너뛴 시험으로는 나무가 자라지 않는다
    quizzes: await toQuizSummaries(quizzes.filter((quiz) => quiz.status !== "skipped")),
    practiceDone: child.practiceDoneAt !== null,
    student: child.student,
  };
}

// 화면이 만든 말의 id → 백엔드가 저장한 설명의 id. 보낸 말을 고칠 때(연필) 쓴다.
const savedExplanations = new Map<string, string>();

function savedExplanationId(utteranceId: string): string | null {
  // 수업을 다시 불러온 뒤에는 말의 id가 백엔드의 번호 그대로다.
  return savedExplanations.get(utteranceId) ?? (/^\d+$/.test(utteranceId) ? utteranceId : null);
}

export const httpApi: ApiClient = {
  ...mockApi,
  ...accountApi,

  async getLessons() {
    const childId = currentChildId();
    if (!childId) return mockLessons;
    const { lessons } = await readHome(childId);
    return Promise.all(
      mockLessons.map(async (lesson) => {
        const match = lessons.find((other) => isSameLesson(lesson, other));
        if (!match) return lesson;
        const { today_question, recall_questions } = await readLesson(match.id);
        return { ...lesson, todayQuestion: today_question, recallQuestions: recall_questions };
      }),
    );
  },

  async getToday(childId) {
    return (await readHome(childId)).today;
  },

  async getHomeTasks(childId) {
    const [home, child] = await Promise.all([readHome(childId), readChild(childId)]);
    return computeHomeTasks({
      sessions: sessionsFromHome(childId, home),
      quizzes: await toQuizSummaries(home.due_quizzes),
      lessons: mockLessons,
      weekPlan: mockGetWeekPlan(childId),
      practiceDone: child.practiceDoneAt !== null,
    });
  },

  async getHomeTask(childId) {
    return (await httpApi.getHomeTasks(childId))[0];
  },

  // --- 숲과 홈 마을: 나무는 서버의 기록으로 계산하고, 물 준 날과 읽은 편지는 아직 이 기기에 둔다 ---

  async getUnitMap(childId, unitId) {
    return mockGetUnitMap(childId, unitId, await readRecords(childId));
  },

  async getForest(childId, { subject = "science", semester = "5-1" } = {}) {
    return mockGetForest(childId, { ...(await readRecords(childId)), subject, semester });
  },

  async getVillage(childId) {
    return villageFor(childId, await readRecords(childId));
  },

  async getLetters(childId) {
    return lettersFor(childId, await readRecords(childId));
  },

  // --- 수업 ---

  async getSessionsForChild(childId) {
    const { lessons } = await readHome(childId);
    const ids = lessons.flatMap((lesson) => (lesson.session_id === null ? [] : [String(lesson.session_id)]));
    return Promise.all(ids.map(readSession));
  },

  async createSession({ childId, lessonId }) {
    const home = await readHome(childId);
    const match = home.lessons.find((other) => screenLessonId(other) === lessonId);
    if (!match) throw new Error("아직 준비되지 않은 수업이에요");
    const { id } = await write("POST", "/sessions", sessionSchema, { student_id: Number(childId), lesson_id: match.id });
    return readSession(String(id));
  },

  getSession: readSession,

  async saveBoard(sessionId, board) {
    const path = `/sessions/${encodeURIComponent(sessionId)}/board`;
    return toBoardSaveResult(await write("PUT", path, boardSavedSchema, toBackendBoard(board)));
  },

  async setSessionStep(sessionId, step) {
    saveStep(sessionId, step);
    return readSession(sessionId);
  },

  // 이미 보낸 말이면(같은 id) 새로 쌓지 않고 그 설명을 고친다.
  async saveUtterance(sessionId, utterance) {
    const path = `/sessions/${encodeURIComponent(sessionId)}/explanations`;
    const savedId = savedExplanationId(utterance.id);
    const saved = await (savedId
      ? write("PUT", `${path}/${savedId}`, explanationSchema, toUtteranceBody(utterance))
      : write("POST", path, explanationSchema, toUtteranceBody(utterance)));
    savedExplanations.set(utterance.id, String(saved.id));
    return readSession(sessionId);
  },

  async transcribe({ sessionId, audio, words }) {
    if (!lessonOfSession.has(sessionId)) await readSession(sessionId);
    const form = new FormData();
    form.append("audio", audio, "speech");
    for (const word of words) form.append("words", word);
    const path = `/lessons/${encodeURIComponent(lessonOfSession.get(sessionId)!)}/stt`;
    try {
      const { raw_text, text, changes } = await write("POST", path, heardSchema, form);
      return {
        rawText: raw_text,
        text,
        changes: changes.map(({ heard, word, start, end }) => ({ original: heard, corrected: word, start, end })),
      };
    } catch (error) {
      // 422: 녹음이 비었거나 아무 말도 안 들렸다
      if (error instanceof ServerError && error.status === 422) return { rawText: "", text: "", changes: [] };
      throw error;
    }
  },

  async finishSession(sessionId) {
    const finished = await write("POST", `/sessions/${encodeURIComponent(sessionId)}/finish`, sessionFinishedSchema);
    const { basic_quiz: basic, quiz } = finished;
    const [session, basicQuiz] = await Promise.all([readSession(sessionId), basic ? readQuiz(String(basic.id)) : null]);
    const summary = { ...quiz, quiz_id: quiz.id, session_id: finished.session.id, lesson_id: finished.session.lesson_id };
    return { session, basicQuiz, quiz: toQuizSummary(summary, session.lessonId) };
  },

  // --- 쪽지시험 ---

  getQuiz: readQuiz,

  async getQuizzesForChild(childId) {
    return toQuizSummaries(await readQuizzes(childId));
  },

  async startQuiz(quizId) {
    const quiz = await write("POST", `/quizzes/${encodeURIComponent(quizId)}/start`, quizSchema);
    return toQuiz(quiz, await screenLessonIdOf(quiz.lesson_id));
  },

  async requestHint(itemId, step) {
    const hint = await write("POST", `/quiz-items/${encodeURIComponent(itemId)}/hints`, hintSchema, { step });
    return { step: hint.step, text: hint.text, hintsLeft: hint.hints_left };
  },

  async reExplainQuizItem(itemId, utterance) {
    const path = `/quiz-items/${encodeURIComponent(itemId)}/re-explain`;
    return toQuizItem(await write("POST", path, quizItemSchema, toUtteranceBody(utterance)));
  },

  async saveQuizBoard(quizId, board) {
    const { sessionId } = await readQuiz(quizId);
    return httpApi.saveBoard(sessionId, board);
  },

  async skipQuiz(quizId) {
    await write("POST", `/quizzes/${encodeURIComponent(quizId)}/skip`, scheduledQuizSchema);
    return readQuiz(quizId);
  },

  async postponeQuiz(quizId) {
    const [quiz, { today }] = await Promise.all([readQuiz(quizId), readHome(currentChild())]);
    const due_date = addDays(quiz.dueDate > today ? quiz.dueDate : today, 1);
    await write("POST", `/quizzes/${encodeURIComponent(quizId)}/postpone`, scheduledQuizSchema, { due_date });
    return readQuiz(quizId);
  },

  async finishQuiz(quizId) {
    const { next_quiz: next } = await write("POST", `/quizzes/${encodeURIComponent(quizId)}/finish`, quizFinishedSchema);
    const quiz = await readQuiz(quizId);
    if (!next) return quiz;
    const nextQuiz: Quiz = {
      ...quiz,
      id: String(next.id),
      roundNo: next.round_no,
      kind: next.kind,
      dueDate: next.due_date,
      status: next.status === "skipped" ? "done" : next.status,
      followup: null,
      items: [],
    };
    return { ...quiz, nextQuiz };
  },

  async saveFollowup(quizId, utterance) {
    await write("POST", `/quizzes/${encodeURIComponent(quizId)}/followup`, anything, toUtteranceBody(utterance));
  },

  async devSkipDays(days) {
    const { today } = await write("POST", `/dev/students/${currentChild()}/skip-days`, studentSchema, { days });
    mockSyncToday(today);
  },

  // --- 이번 주 계획: 계획표는 이 기기에 두고, 쪽지시험 날짜만 백엔드를 따른다 ---

  async createWeekPlan(childId) {
    return mockCreateWeekPlan(childId, await httpApi.getQuizzesForChild(childId));
  },

  async setPlanDay(childId, date, item) {
    if (item?.kind !== "quiz") return mockApi.setPlanDay(childId, date, item);
    const path = `/quizzes/${encodeURIComponent(item.quizId)}/postpone`;
    await write("POST", path, scheduledQuizSchema, { due_date: date });
    const plan = mockGetWeekPlan(childId);
    if (!plan) throw new Error("이번 주 계획을 먼저 짜야 해요");
    return plan;
  },
};
