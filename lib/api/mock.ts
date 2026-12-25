import { z } from "zod";
import type { ApiClient } from "@/lib/api/client";
import {
  boardSaveResultSchema,
  childSchema,
  consentStatusSchema,
  finishSessionResultSchema,
  homeTaskSchema,
  lessonPublicSchema,
  quizItemSchema,
  quizSchema,
  hintSchema,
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
import tutorialLesson from "@/content/lessons/tutorial.json";
import { getOpeningSeenAt, markOpeningSeen } from "@/lib/api/device";
import { mockLessons, mockUnitSummaries } from "@/lib/api/mock/fixtures";
import {
  mockAddUtterance,
  mockCreateSession,
  mockDeleteSessionsForChild,
  mockFinishSession,
  mockGetSession,
  mockGetSessionsForChild,
  mockSaveBoard,
  mockSetSessionStep,
} from "@/lib/api/mock/sessions";
import {
  mockCompleteSignup,
  mockCurrentChildId,
  mockDeleteCurrentGuardian,
  mockFindGuardianByEmail,
  mockCurrentGuardianId,
  mockGetCurrentGuardianConsents,
  mockLogin,
  mockLogout,
  mockSetConsent,
  mockSetCurrentGuardianId,
  mockSetCurrentChildId,
  mockVerifyCurrentGuardianPassword,
} from "@/lib/api/mock/auth";
import {
  mockAllChildren,
  mockChildrenForGuardian,
  mockConsumeConnectCode,
  mockCreateChild,
  mockCreateConnectCode,
  mockCreateStudent,
  mockDevSetCharacters,
  mockDevReset,
  mockDeleteChildrenForGuardian,
  mockGetChild,
  mockMarkPracticeDone,
  mockMarkWelcomed,
  mockSetChildPin,
  mockSetChildrenConsentFlags,
  mockUpdateNickname,
  mockUpdateStudentName,
  mockVerifyChildPin,
} from "@/lib/api/mock/children";
import { mockRequestPhoneCode, mockVerifyPhoneCode } from "@/lib/api/mock/phoneVerify";
import { mockGetLetters, mockMarkLetterRead } from "@/lib/api/mock/letters";
import { litLanternsFor, villageStageFor } from "@/lib/rules/village";
import { mockBloomedDays, mockGetGarden, mockWaterGarden } from "@/lib/api/mock/garden";
import { mockGetForest, mockGetUnitMap } from "@/lib/api/mock/unitMap";
import {
  mockCreateWeekPlan,
  mockDeleteWeekPlansForChild,
  mockGetWeekPlan,
  mockSetPlanDay,
  mockSetRestApproval,
} from "@/lib/api/mock/weekPlan";
import { computeHomeTask, computeHomeTasks } from "@/lib/rules/homeStatus";
import {
  mockCreateQuizzesForSession,
  mockDeleteQuizzesForChild,
  mockGetQuiz,
  mockGetQuizzesForChild,
} from "@/lib/api/mock/quizzes";
import {
  mockDevSkipDays,
  mockEditQuizBoard,
  mockFinishQuiz,
  mockPostponeQuiz,
  mockReExplainQuizItem,
  mockRequestHint,
  mockSaveFollowup,
  mockSkipQuiz,
  mockStartQuiz,
} from "@/lib/api/mock/quizFlow";

function delay<T>(value: T, ms = 80): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

const CONSENT_VERSION = "검토 전 예시";

export const mockApi: ApiClient = {
  async getChildren() {
    const children = await delay(mockAllChildren());
    return children.map((child) => childSchema.parse(child));
  },

  async getLessons() {
    const lessons = await delay(mockLessons);
    return lessons.map((lesson) => lessonPublicSchema.parse(lesson));
  },

  async getUnits() {
    const units = await delay(mockUnitSummaries);
    return units.map((unit) => unitSummarySchema.parse(unit));
  },

  async getHomeTasks(childId) {
    const child = mockGetChild(childId);
    const [sessions, quizzes, lessons, weekPlan] = await Promise.all([
      mockGetSessionsForChild(childId),
      mockGetQuizzesForChild(childId),
      mockLessons,
      mockGetWeekPlan(childId),
    ]);
    const tasks = await delay(
      computeHomeTasks({ sessions, quizzes, lessons, weekPlan, practiceDone: child.practiceDoneAt !== null }),
    );
    return tasks.map((task) => homeTaskSchema.parse(task));
  },

  async getHomeTask(childId) {
    const child = mockGetChild(childId);
    const [sessions, quizzes, lessons, weekPlan] = await Promise.all([
      mockGetSessionsForChild(childId),
      mockGetQuizzesForChild(childId),
      mockLessons,
      mockGetWeekPlan(childId),
    ]);
    const task = await delay(
      computeHomeTask({ sessions, quizzes, lessons, weekPlan, practiceDone: child.practiceDoneAt !== null }),
    );
    return homeTaskSchema.parse(task);
  },

  async checkEmailAvailable(email) {
    const existing = await delay(mockFindGuardianByEmail(email));
    return existing === null;
  },

  async requestPhoneCode(phone) {
    await delay(mockRequestPhoneCode(phone));
  },

  async verifyPhoneCode(code) {
    return delay(mockVerifyPhoneCode(code));
  },

  async completeSignup(input) {
    const now = new Date().toISOString();
    const consents = {
      terms: { agreed: input.consents.terms, version: CONSENT_VERSION, at: now },
      childData: { agreed: input.consents.childData, version: CONSENT_VERSION, at: now },
      voice: { agreed: input.consents.voice, version: CONSENT_VERSION, at: now },
      research: { agreed: input.consents.research, version: CONSENT_VERSION, at: now },
      friendsVisibility: { agreed: input.consents.friendsVisibility, version: CONSENT_VERSION, at: now },
    };
    await delay(mockCompleteSignup({ name: input.name, email: input.email, password: input.password, consents }));
  },

  async login(email, password) {
    await delay(mockLogin(email, password));
  },

  async logout() {
    await delay(mockLogout());
  },

  async getOpeningSeenAt() {
    return delay(getOpeningSeenAt());
  },

  async markOpeningSeen() {
    await delay(markOpeningSeen());
  },

  async isLoggedIn() {
    return delay(mockCurrentGuardianId() !== null);
  },

  async getMyChildren() {
    const guardianId = mockCurrentGuardianId();
    if (!guardianId) return [];
    const children = await delay(mockChildrenForGuardian(guardianId));
    return children.map((child) => childSchema.parse(child));
  },

  async createChild(input) {
    const guardianId = mockCurrentGuardianId();
    if (!guardianId) throw new Error("로그인이 필요해요");
    const child = await delay(mockCreateChild(guardianId, input));
    return childSchema.parse(child);
  },

  async verifyGuardianPassword(password) {
    return delay(mockVerifyCurrentGuardianPassword(password));
  },

  async getTutorialLesson() {
    return delay(tutorialLessonSchema.parse(tutorialLesson));
  },

  async setChildPin(childId, pin) {
    const child = await delay(mockSetChildPin(childId, pin));
    return childSchema.parse(child);
  },

  async verifyChildPin(childId, pin) {
    return delay(mockVerifyChildPin(childId, pin));
  },

  async createConnectCode(childId) {
    return delay(mockCreateConnectCode(childId));
  },

  async connectWithCode(code) {
    const found = await delay(mockConsumeConnectCode(code));
    if (!found) return null;
    mockSetCurrentGuardianId(found.guardianId);
    mockSetCurrentChildId(found.child.id);
    return childSchema.parse(found.child);
  },

  async markWelcomed(childId) {
    const child = await delay(mockMarkWelcomed(childId));
    return childSchema.parse(child);
  },

  async createStudent(childId, animal, name) {
    const child = await delay(mockCreateStudent(childId, animal, name));
    return childSchema.parse(child);
  },

  async markPracticeDone(childId) {
    const child = await delay(mockMarkPracticeDone(childId));
    return childSchema.parse(child);
  },

  async updateStudentName(childId, name) {
    const child = await delay(mockUpdateStudentName(childId, name));
    return childSchema.parse(child);
  },

  async updateNickname(childId, nickname) {
    const child = await delay(mockUpdateNickname(childId, nickname));
    return childSchema.parse(child);
  },

  async getSessionsForChild(childId) {
    const sessions = await delay(mockGetSessionsForChild(childId));
    return sessions.map((session) => sessionSchema.parse(session));
  },

  async selectChild(childId) {
    await delay(mockSetCurrentChildId(childId));
  },

  async getCurrentChildId() {
    return delay(mockCurrentChildId());
  },

  async createSession(input) {
    const session = await delay(mockCreateSession(input));
    return sessionSchema.parse(session);
  },

  async getSession(id) {
    const session = await delay(mockGetSession(id));
    return sessionSchema.parse(session);
  },

  async saveBoard(sessionId, board) {
    const result = await delay(mockSaveBoard(sessionId, board));
    return boardSaveResultSchema.parse(result);
  },

  async setSessionStep(sessionId, step) {
    const session = await delay(mockSetSessionStep(sessionId, step));
    return sessionSchema.parse(session);
  },

  async saveUtterance(sessionId, utterance) {
    const session = await delay(mockAddUtterance(sessionId, utterance));
    return sessionSchema.parse(session);
  },

  async finishSession(sessionId) {
    const session = mockFinishSession(sessionId);
    const { basicQuiz, quiz } = mockCreateQuizzesForSession({
      sessionId,
      lessonId: session.lessonId,
    });
    const result = await delay({ session, basicQuiz, quiz });
    return finishSessionResultSchema.parse(result);
  },

  async getQuiz(id) {
    const quiz = await delay(mockGetQuiz(id));
    return quizSchema.parse(quiz);
  },

  async getQuizzesForChild(childId) {
    const quizzes = await delay(mockGetQuizzesForChild(childId));
    return quizzes.map((quiz) => quizSchema.parse(quiz));
  },

  async startQuiz(quizId) {
    const quiz = await delay(mockStartQuiz(quizId));
    return quizSchema.parse(quiz);
  },

  async requestHint(itemId, step) {
    const { hint } = await delay(mockRequestHint(itemId, step));
    return { ...hintSchema.parse(hint), hintsLeft: hint.hintsLeft };
  },

  async reExplainQuizItem(itemId, utterance) {
    const { item } = await delay(mockReExplainQuizItem(itemId, utterance));
    return quizItemSchema.parse(item);
  },

  async saveQuizBoard(quizId, board) {
    const result = await delay(mockEditQuizBoard(quizId, board));
    return boardSaveResultSchema.parse(result);
  },

  async skipQuiz(quizId) {
    const quiz = await delay(mockSkipQuiz(quizId));
    return quizSchema.parse(quiz);
  },

  async postponeQuiz(quizId) {
    const quiz = await delay(mockPostponeQuiz(quizId));
    return quizSchema.parse(quiz);
  },

  async finishQuiz(quizId) {
    const quiz = await delay(mockFinishQuiz(quizId));
    return quizSchema.parse(quiz);
  },

  async saveFollowup(quizId, utterance) {
    await delay(mockSaveFollowup(quizId, utterance));
  },

  async devSetCharacters(childId, patch) {
    const child = await delay(mockDevSetCharacters(childId, patch));
    return childSchema.parse(child);
  },

  async devSkipDays(days) {
    await delay(mockDevSkipDays(days));
  },

  async devReset() {
    await delay(mockDevReset());
  },

  async getGarden(childId) {
    return gardenSchema.parse(await delay(mockGetGarden(childId)));
  },

  async getVillage(childId) {
    const child = mockGetChild(childId);
    const [sessions, quizzes] = await Promise.all([mockGetSessionsForChild(childId), mockGetQuizzesForChild(childId)]);
    const maps = mockUnitSummaries
      .filter((u) => u.ready)
      .map((u) => mockGetUnitMap(childId, u.id, { sessions, quizzes, practiceDone: child.practiceDoneAt !== null }));
    const fruitTrees = maps.reduce((sum, m) => sum + m.nodes.filter((n) => n.tree === "fruit").length, 0);
    // 게시판에는 읽은 편지가 붙는다. 읽지 않은 편지는 먼저 봉투로 떨어진다(B5).
    const letters = await mockApi.getLetters(childId);
    const village = {
      villageStage: villageStageFor(fruitTrees),
      fruitTrees,
      litLanterns: litLanternsFor(maps.map((m) => m.nodes)),
      garden: mockGetGarden(childId),
      pinnedLetterIds: letters.filter((l) => l.readAt).map((l) => l.id),
    };
    return villageSchema.parse(await delay(village));
  },

  async waterGarden(childId) {
    return gardenSchema.parse(await delay(mockWaterGarden(childId)));
  },

  async getLetters(childId) {
    const child = mockGetChild(childId);
    if (!child.student) return [];
    const [sessions, quizzes] = await Promise.all([mockGetSessionsForChild(childId), mockGetQuizzesForChild(childId)]);
    const maps = mockUnitSummaries
      .filter((u) => u.ready)
      .map((u) => mockGetUnitMap(childId, u.id, { sessions, quizzes, practiceDone: child.practiceDoneAt !== null }));
    const letters = mockGetLetters(childId, {
      studentName: child.student.name,
      animal: child.student.animal,
      firstBloomOn: [...mockBloomedDays(childId)].sort()[0] ?? null,
      hasFruitTree: maps.some((m) => m.nodes.some((n) => n.tree === "fruit")),
      unitAllFruit: maps.some((m) => m.nodes.length > 0 && m.nodes.every((n) => n.tree === "fruit")),
    });
    return z.array(letterSchema).parse(await delay(letters));
  },

  async markLetterRead(letterId) {
    await delay(mockMarkLetterRead(letterId));
  },

  async getForest(childId, query = {}) {
    const [sessions, quizzes] = await Promise.all([mockGetSessionsForChild(childId), mockGetQuizzesForChild(childId)]);
    const child = mockGetChild(childId);
    const forest = await delay(
      mockGetForest(childId, {
        sessions,
        quizzes,
        practiceDone: child.practiceDoneAt !== null,
        subject: query.subject ?? "science",
        semester: query.semester ?? "5-1",
      }),
    );
    return forestSchema.parse(forest);
  },

  async getUnitMap(childId, unitId) {
    const [sessions, quizzes] = await Promise.all([mockGetSessionsForChild(childId), mockGetQuizzesForChild(childId)]);
    const child = mockGetChild(childId);
    const map = await delay(mockGetUnitMap(childId, unitId, { sessions, quizzes, practiceDone: child.practiceDoneAt !== null }));
    return unitMapSchema.parse(map);
  },

  async getWeekPlan(childId) {
    const plan = await delay(mockGetWeekPlan(childId));
    return plan ? weekPlanSchema.parse(plan) : null;
  },

  async createWeekPlan(childId) {
    const quizzes = await delay(mockGetQuizzesForChild(childId));
    const plan = mockCreateWeekPlan(childId, quizzes);
    return weekPlanSchema.parse(plan);
  },

  async setPlanDay(childId, date, item) {
    const plan = await delay(mockSetPlanDay(childId, date, item));
    return weekPlanSchema.parse(plan);
  },

  async setRestApproval(childId, date, approval) {
    const plan = await delay(mockSetRestApproval(childId, date, approval));
    return weekPlanSchema.parse(plan);
  },

  async getConsents() {
    const consents = mockGetCurrentGuardianConsents();
    if (!consents) throw new Error("로그인이 필요해요");
    const status = Object.fromEntries(
      Object.entries(consents).map(([key, value]) => [key, { agreed: value.agreed, at: value.at }]),
    );
    return consentStatusSchema.parse(await delay(status));
  },

  async setConsent(key, agreed) {
    const updated = mockSetConsent(key, agreed);
    const guardianId = mockCurrentGuardianId();
    if (guardianId && key === "voice") {
      mockSetChildrenConsentFlags(guardianId, { voiceAllowed: agreed });
    } else if (guardianId && key === "friendsVisibility") {
      mockSetChildrenConsentFlags(guardianId, { friendsAllowed: agreed });
    }
    const status = Object.fromEntries(
      Object.entries(updated).map(([k, value]) => [k, { agreed: value.agreed, at: value.at }]),
    );
    return consentStatusSchema.parse(await delay(status));
  },

  async deleteChildData(childId) {
    mockDeleteSessionsForChild(childId);
    mockDeleteQuizzesForChild(childId);
    mockDeleteWeekPlansForChild(childId);
    await delay(undefined);
  },

  async deleteAccount() {
    const guardianId = mockCurrentGuardianId();
    if (guardianId) {
      const removedIds = mockDeleteChildrenForGuardian(guardianId);
      for (const childId of removedIds) {
        mockDeleteSessionsForChild(childId);
        mockDeleteQuizzesForChild(childId);
        mockDeleteWeekPlansForChild(childId);
      }
    }
    mockDeleteCurrentGuardian();
    await delay(undefined);
  },
};
