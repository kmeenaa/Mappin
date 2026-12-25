import type { ApiClient } from "@/lib/api/client";
import {
  apiErrorBodySchema,
  boardSaveResultSchema,
  childSchema,
  consentStatusSchema,
  finishSessionResultSchema,
  homeTaskSchema,
  hintSchema,
  lessonPublicSchema,
  quizItemSchema,
  quizSchema,
  sessionSchema,
  unitMapSchema,
  forestSchema,
  gardenSchema,
  villageSchema,
  letterSchema,
  tutorialLessonSchema,
  unitSummarySchema,
  weekPlanSchema,
} from "@/lib/api/contract";
import { getOpeningSeenAt, markOpeningSeen } from "@/lib/api/device";
import { toUtteranceBody } from "@/lib/api/utteranceBody";
import { z } from "zod";

const BASE_URL = "https://mappin-api-xe0p.onrender.com";

async function request<T>(
  path: string,
  schema: { parse: (v: unknown) => T },
  init?: RequestInit,
): Promise<T> {
  const url = path.startsWith("http") ? path : `${BASE_URL}${path}`;
  const res = await fetch(url, { ...init, signal: init?.signal ?? AbortSignal.timeout(60000) });
  const body: unknown = await res.json();
  if (!res.ok) {
    const { detail } = apiErrorBodySchema.parse(body);
    throw new Error(detail);
  }
  return schema.parse(body);
}

function jsonInit(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export const httpApi: ApiClient = {
  getChildren() {
    return request(`/api/children`, { parse: (v) => (v as unknown[]).map((c) => childSchema.parse(c)) });
  },

  getUnits() {
    return request("/units", { parse: (v) => (v as unknown[]).map((u) => unitSummarySchema.parse(u)) });
  },

  getLessons() {
    return request(`/api/lessons`, { parse: (v) => (v as unknown[]).map((l) => lessonPublicSchema.parse(l)) });
  },

  getHomeTask(childId) {
    return request(`/students/${encodeURIComponent(childId)}/home`, homeTaskSchema);
  },

  async getHomeTasks(childId) {
    // 서버는 아직 할 일을 한 가지만 준다. 최대 2개 규칙은 서버가 맞추면 여기서 배열로 받는다.
    return [await request(`/students/${encodeURIComponent(childId)}/home`, homeTaskSchema)];
  },

  createSession(input) {
    return request(`/sessions`, sessionSchema, jsonInit("POST", input));
  },

  getSession(id) {
    return request(`/sessions/${encodeURIComponent(id)}`, sessionSchema);
  },

  saveBoard(sessionId, board) {
    return request(`/sessions/${encodeURIComponent(sessionId)}/board`, boardSaveResultSchema, jsonInit("PUT", board));
  },

  setSessionStep(sessionId, step) {
    return request(`/sessions/${encodeURIComponent(sessionId)}/step`, sessionSchema, jsonInit("POST", { step }));
  },

  saveUtterance(sessionId, utterance) {
    return request(`/sessions/${encodeURIComponent(sessionId)}/explanations`, sessionSchema, jsonInit("POST", toUtteranceBody(utterance)));
  },

  finishSession(sessionId) {
    return request(`/sessions/${encodeURIComponent(sessionId)}/finish`, finishSessionResultSchema, jsonInit("POST", {}));
  },

  getQuiz(id) {
    return request(`/quizzes/${encodeURIComponent(id)}`, quizSchema);
  },

  getQuizzesForChild(childId) {
    return request(`/students/${encodeURIComponent(childId)}/quizzes`, {
      parse: (v) => (v as unknown[]).map((q) => quizSchema.parse(q)),
    });
  },

  startQuiz(quizId) {
    return request(`/quizzes/${encodeURIComponent(quizId)}/start`, quizSchema, jsonInit("POST", {}));
  },

  requestHint(itemId, step) {
    return request(
      `/quiz-items/${encodeURIComponent(itemId)}/hints`,
      { parse: (v) => ({ ...hintSchema.parse(v), hintsLeft: (v as { hints_left?: number }).hints_left ?? 0 }) },
      jsonInit("POST", { step }),
    );
  },

  reExplainQuizItem(itemId, utterance) {
    return request(`/quiz-items/${encodeURIComponent(itemId)}/re-explain`, quizItemSchema, jsonInit("POST", toUtteranceBody(utterance)));
  },

  saveQuizBoard(quizId, board) {
    return request(`/quizzes/${encodeURIComponent(quizId)}/board`, boardSaveResultSchema, jsonInit("PUT", board));
  },

  skipQuiz(quizId) {
    return request(`/quizzes/${encodeURIComponent(quizId)}/skip`, quizSchema, jsonInit("POST", {}));
  },

  postponeQuiz(quizId) {
    return request(`/quizzes/${encodeURIComponent(quizId)}/postpone`, quizSchema, jsonInit("POST", {}));
  },

  finishQuiz(quizId) {
    return request(`/quizzes/${encodeURIComponent(quizId)}/finish`, quizSchema, jsonInit("POST", {}));
  },

  async saveFollowup(quizId, utterance) {
    await request(`/quizzes/${encodeURIComponent(quizId)}/followup`, { parse: () => undefined }, jsonInit("POST", toUtteranceBody(utterance)));
  },

  async devSetCharacters() {
    throw new Error("개발 전용 기능은 가짜 API에서만 쓸 수 있어요");
  },

  async devReset() {
    throw new Error("개발 전용 기능은 가짜 API에서만 쓸 수 있어요");
  },

  async devSkipDays(days) {
    await request(`/dev/students/me/skip-days`, { parse: () => undefined }, jsonInit("POST", { days }));
  },

  async checkEmailAvailable(email) {
    const result = await request(
      `/api/guardians/check-email?email=${encodeURIComponent(email)}`,
      z.object({ available: z.boolean() }),
    );
    return result.available;
  },

  async requestPhoneCode(phone) {
    await request(`/api/guardians/phone-code`, { parse: () => undefined }, jsonInit("POST", { phone }));
  },

  verifyPhoneCode(code) {
    return request(
      `/api/guardians/phone-code/verify`,
      z.object({ success: z.boolean(), expired: z.boolean(), attemptsLeft: z.number() }),
      jsonInit("POST", { code }),
    );
  },

  async completeSignup(input) {
    await request(`/api/guardians`, { parse: () => undefined }, jsonInit("POST", input));
  },

  async login(email, password) {
    await request(`/api/guardians/login`, { parse: () => undefined }, jsonInit("POST", { email, password }));
  },

  async logout() {
    await request(`/api/guardians/logout`, { parse: () => undefined }, jsonInit("POST", {}));
  },

  async getOpeningSeenAt() {
    return getOpeningSeenAt();
  },

  async markOpeningSeen() {
    markOpeningSeen();
  },

  async isLoggedIn() {
    const result = await request(`/api/guardians/me`, z.object({ loggedIn: z.boolean() }));
    return result.loggedIn;
  },

  getMyChildren() {
    return request(`/api/children/mine`, { parse: (v) => (v as unknown[]).map((c) => childSchema.parse(c)) });
  },

  createChild(input) {
    return request(`/api/children`, childSchema, jsonInit("POST", input));
  },

  async verifyGuardianPassword(password) {
    const result = await request(
      `/api/guardians/me/verify-password`,
      z.object({ valid: z.boolean() }),
      jsonInit("POST", { password }),
    );
    return result.valid;
  },

  getTutorialLesson() {
    return request(`/tutorial`, tutorialLessonSchema);
  },

  setChildPin(childId, pin) {
    return request(`/children/${encodeURIComponent(childId)}/pin`, childSchema, jsonInit("PUT", { pin }));
  },

  async verifyChildPin(childId, pin) {
    const result = await request(
      `/children/${encodeURIComponent(childId)}/pin/verify`,
      z.object({ ok: z.boolean() }),
      jsonInit("POST", { pin }),
    );
    return result.ok;
  },

  async createConnectCode(childId) {
    const result = await request(
      `/children/${encodeURIComponent(childId)}/connect-code`,
      z.object({ code: z.string(), expires_at: z.string() }),
      jsonInit("POST", {}),
    );
    return { code: result.code, expiresAt: result.expires_at };
  },

  async connectWithCode(code) {
    try {
      return await request(`/connect`, childSchema, jsonInit("POST", { code }));
    } catch {
      return null;
    }
  },

  markWelcomed(childId) {
    return request(`/api/children/${encodeURIComponent(childId)}/welcomed`, childSchema, jsonInit("POST", {}));
  },

  createStudent(childId, animal, name) {
    return request(`/students/${encodeURIComponent(childId)}/pet`, childSchema, jsonInit("POST", { animal, name }));
  },

  markPracticeDone(childId) {
    return request(`/students/${encodeURIComponent(childId)}/practice`, childSchema, jsonInit("POST", {}));
  },

  updateStudentName(childId, name) {
    return request(`/students/${encodeURIComponent(childId)}/pet`, childSchema, jsonInit("PATCH", { name }));
  },

  updateNickname(childId, nickname) {
    return request(`/api/children/${encodeURIComponent(childId)}/nickname`, childSchema, jsonInit("PUT", { nickname }));
  },

  getSessionsForChild(childId) {
    return request(`/api/children/${encodeURIComponent(childId)}/sessions`, {
      parse: (v) => (v as unknown[]).map((s) => sessionSchema.parse(s)),
    });
  },

  async selectChild(childId) {
    await request(`/api/guardians/me/current-child`, { parse: () => undefined }, jsonInit("POST", { childId }));
  },

  async getCurrentChildId() {
    const result = await request(`/api/guardians/me/current-child`, z.object({ childId: z.string().nullable() }));
    return result.childId;
  },

  getUnitMap(childId, unitId) {
    return request(`/units/${encodeURIComponent(unitId)}/map?childId=${encodeURIComponent(childId)}`, unitMapSchema);
  },

  getForest(childId, query = {}) {
    const params = new URLSearchParams({ semester: query.semester ?? "5-1", subject: query.subject ?? "science" });
    return request(`/students/${encodeURIComponent(childId)}/forest?${params}`, forestSchema);
  },

  getGarden(childId) {
    return request(`/students/${encodeURIComponent(childId)}/garden`, gardenSchema);
  },

  getVillage(childId) {
    return request(`/students/${encodeURIComponent(childId)}/village`, villageSchema);
  },

  waterGarden(childId) {
    return request(`/students/${encodeURIComponent(childId)}/garden/water`, gardenSchema, jsonInit("POST", {}));
  },

  getLetters(childId) {
    return request(`/students/${encodeURIComponent(childId)}/letters`, z.array(letterSchema));
  },

  async markLetterRead(letterId) {
    await request(`/letters/${encodeURIComponent(letterId)}/read`, z.unknown(), jsonInit("POST", {}));
  },

  async getWeekPlan(childId) {
    const url = `${BASE_URL}/api/children/${encodeURIComponent(childId)}/week-plan`;
    const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (res.status === 404) return null;
    const body: unknown = await res.json();
    if (!res.ok) {
      const { detail } = apiErrorBodySchema.parse(body);
      throw new Error(detail);
    }
    return weekPlanSchema.parse(body);
  },

  createWeekPlan(childId) {
    return request(`/api/children/${encodeURIComponent(childId)}/week-plan`, weekPlanSchema, jsonInit("POST", {}));
  },

  setPlanDay(childId, date, item) {
    return request(
      `/api/children/${encodeURIComponent(childId)}/week-plan/days/${encodeURIComponent(date)}`,
      weekPlanSchema,
      jsonInit("PUT", { item }),
    );
  },

  setRestApproval(childId, date, approval) {
    return request(
      `/api/children/${encodeURIComponent(childId)}/week-plan/days/${encodeURIComponent(date)}/rest-approval`,
      weekPlanSchema,
      jsonInit("PUT", { approval }),
    );
  },

  getConsents() {
    return request(`/api/guardians/me/consents`, consentStatusSchema);
  },

  setConsent(key, agreed) {
    return request(`/api/guardians/me/consents/${encodeURIComponent(key)}`, consentStatusSchema, jsonInit("PUT", { agreed }));
  },

  async deleteChildData(childId) {
    await request(`/api/children/${encodeURIComponent(childId)}/data`, { parse: () => undefined }, { method: "DELETE" });
  },

  async deleteAccount() {
    await request(`/api/guardians/me`, { parse: () => undefined }, { method: "DELETE" });
  },
};
