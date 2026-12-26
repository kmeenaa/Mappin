// 보호자 계정, 동의, 아이 프로필. 모두 서버에 저장하고, 이 기기에는 로그인 토큰과 고른 아이만 둔다.

import { z } from "zod";
import type { ApiClient, ConsentKey, ConsentStatus } from "@/lib/api/client";
import { clearLogin, currentChildId, loginToken, saveCurrentChild, saveLogin } from "@/lib/api/backend/login";
import { toChild } from "@/lib/api/backend/mappers";
import { get, ServerError, write } from "@/lib/api/backend/request";
import {
  checkSchema,
  childSchema,
  connectCodeSchema,
  connectedSchema,
  consentsSchema,
  emailCheckSchema,
  tokenSchema,
  type BackendConsents,
} from "@/lib/api/backend/schemas";
import { mockDeleteWeekPlansForChild } from "@/lib/api/mock/weekPlan";
import { CONSENT_VERSION } from "@/lib/consentVersion";
import { STUDENT_ANIMAL_INFO } from "@/content/students";
import type { Child } from "@/lib/types";

const nothing = z.unknown();
const WITHOUT_LOGIN = { anonymous: true };

const SERVER_CONSENT = {
  terms: "terms",
  childData: "child_data",
  voice: "voice",
  research: "research",
  friendsVisibility: "friends_visibility",
} as const satisfies Record<ConsentKey, string>;

function toConsentStatus(consents: BackendConsents): ConsentStatus {
  const { terms, child_data: childData, voice, research, friends_visibility: friendsVisibility } = consents;
  return { terms, childData, voice, research, friendsVisibility };
}

const childPath = (childId: string) => `/children/${encodeURIComponent(childId)}`;

async function readChildren(): Promise<Child[]> {
  return (await get("/children", z.array(childSchema))).map(toChild);
}

export async function readChild(childId: string): Promise<Child> {
  const child = (await readChildren()).find((c) => c.id === childId);
  if (!child) throw new Error("아이를 찾을 수 없어요");
  return child;
}

async function changeChild(method: "POST" | "PUT" | "PATCH", path: string, body?: unknown): Promise<Child> {
  return toChild(await write(method, path, childSchema, body));
}

// 너무 많이 틀려 잠시 막혔을 때(429)도 화면에는 맞지 않는다고만 알린다. 남은 횟수는 보여주지 않는다 (A7-1).
async function check(path: string, body: unknown): Promise<boolean> {
  try {
    return (await write("POST", path, checkSchema, body)).ok;
  } catch (error) {
    if (error instanceof ServerError && error.status === 429) return false;
    throw error;
  }
}

export const accountApi = {
  // --- 가입과 로그인. 휴대폰 확인(A4)은 확인 방법이 정해질 때까지 가짜 API를 쓰고 번호를 서버로 보내지 않는다 ---

  async checkEmailAvailable(email) {
    return (await write("POST", "/auth/email-check", emailCheckSchema, { email }, WITHOUT_LOGIN)).available;
  },

  async completeSignup({ name, email, password, consents }) {
    const body = {
      name,
      email,
      password,
      consents: Object.fromEntries(
        (Object.keys(SERVER_CONSENT) as ConsentKey[]).map((key) => [SERVER_CONSENT[key], consents[key]]),
      ),
      consent_version: CONSENT_VERSION,
    };
    saveLogin((await write("POST", "/auth/signup", tokenSchema, body, WITHOUT_LOGIN)).token);
  },

  async login(email, password) {
    saveLogin((await write("POST", "/auth/login", tokenSchema, { email, password }, WITHOUT_LOGIN)).token);
  },

  // 서버가 잠들어 있어도 이 기기에서는 바로 로그아웃한다. 토큰은 지우기 전에 요청에 담긴다.
  async logout() {
    write("POST", "/auth/logout", nothing).catch(() => {});
    clearLogin();
  },

  async isLoggedIn() {
    return loginToken() !== null;
  },

  async verifyGuardianPassword(password) {
    return check("/auth/password-check", { password });
  },

  // --- 아이 프로필 ---

  getChildren: readChildren,
  getMyChildren: readChildren,

  // 음성과 친구 허용은 서버가 보호자의 동의 기록에서 정한다.
  async createChild({ nickname, teacher }) {
    return changeChild("POST", "/children", { nickname, teacher });
  },

  async selectChild(childId) {
    saveCurrentChild(childId);
  },

  async getCurrentChildId() {
    return currentChildId();
  },

  async updateNickname(childId, nickname) {
    return changeChild("PATCH", childPath(childId), { nickname });
  },

  async markWelcomed(childId) {
    return changeChild("POST", `${childPath(childId)}/welcome`);
  },

  async markPracticeDone(childId) {
    return changeChild("POST", `${childPath(childId)}/practice`);
  },

  async createStudent(childId, animal, name) {
    return changeChild("POST", `${childPath(childId)}/pet`, { animal, name });
  },

  async updateStudentName(childId, name) {
    return changeChild("PATCH", `${childPath(childId)}/pet`, { name });
  },

  async setChildPin(childId, pin) {
    return changeChild("PUT", `${childPath(childId)}/pin`, { pin });
  },

  async verifyChildPin(childId, pin) {
    return check(`${childPath(childId)}/pin/verify`, { pin });
  },

  async devSetCharacters(childId, { teacher, studentAnimal }) {
    const { student } = await readChild(childId);
    const pet = studentAnimal && {
      animal: studentAnimal,
      name: student?.name ?? STUDENT_ANIMAL_INFO[studentAnimal].exampleName,
    };
    return changeChild("PUT", `/dev${childPath(childId)}/characters`, { teacher, pet });
  },

  // --- 기기 연결 코드 ---

  async createConnectCode(childId) {
    const { code, expires_at } = await write("POST", `${childPath(childId)}/connect-code`, connectCodeSchema);
    return { code, expiresAt: expires_at };
  },

  async connectWithCode(code) {
    try {
      const { token, child } = await write("POST", "/connect", connectedSchema, { code }, WITHOUT_LOGIN);
      saveLogin(token);
      saveCurrentChild(String(child.id));
      return toChild(child);
    } catch (error) {
      if (error instanceof ServerError && [404, 429].includes(error.status)) return null;
      throw error;
    }
  },

  // --- 동의와 삭제 ---

  async getConsents() {
    return toConsentStatus(await get("/consents", consentsSchema));
  },

  async setConsent(key, agreed) {
    const body = { agreed, version: CONSENT_VERSION };
    return toConsentStatus(await write("PUT", `/consents/${SERVER_CONSENT[key]}`, consentsSchema, body));
  },

  async deleteChildData(childId) {
    await write("DELETE", `${childPath(childId)}/records`, nothing);
    mockDeleteWeekPlansForChild(childId);
  },

  async deleteAccount() {
    const children = await readChildren();
    await write("DELETE", "/account", nothing);
    children.forEach((child) => mockDeleteWeekPlansForChild(child.id));
    clearLogin();
  },
} satisfies Partial<ApiClient>;
