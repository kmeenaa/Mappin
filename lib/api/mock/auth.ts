import { readJson, writeJson } from "@/lib/api/mock/storage";

// 보호자 계정 (가짜 백엔드). 비밀번호는 기기에 "기억"시키는 용도가 아니라, 이 데모에 실제 서버가 없어
// mock이 서버 역할을 대신 하느라 어쩔 수 없이 들고 있는 값이다. 실제 백엔드는 해시로 저장한다 (구현 순서 7).
export type ConsentKey = "terms" | "childData" | "voice" | "research" | "friendsVisibility";
export type ConsentRecord = Record<ConsentKey, { agreed: boolean; version: string; at: string }>;

type Guardian = {
  id: string;
  name: string;
  email: string;
  password: string;
  consents: ConsentRecord;
  createdAt: string;
};

const GUARDIANS_KEY = "mappin:guardians";
const CURRENT_GUARDIAN_KEY = "mappin:session:currentGuardianId";
const CURRENT_CHILD_KEY = "mappin:session:currentChildId";

function readGuardians(): Guardian[] {
  return readJson<Guardian[]>(GUARDIANS_KEY) ?? [];
}

function writeGuardians(guardians: Guardian[]) {
  writeJson(GUARDIANS_KEY, guardians);
}

export function mockFindGuardianByEmail(email: string): Guardian | null {
  return readGuardians().find((g) => g.email.toLowerCase() === email.toLowerCase()) ?? null;
}

export function mockCompleteSignup(input: {
  name: string;
  email: string;
  password: string;
  consents: ConsentRecord;
}): string {
  const guardian: Guardian = {
    id: crypto.randomUUID(),
    name: input.name,
    email: input.email,
    password: input.password,
    consents: input.consents,
    createdAt: new Date().toISOString(),
  };
  writeGuardians([...readGuardians(), guardian]);
  writeJson(CURRENT_GUARDIAN_KEY, guardian.id);
  return guardian.id;
}

// 실패해도 이메일/비밀번호 중 무엇이 틀렸는지 알려주지 않는다 (A6 완료 기준).
export function mockLogin(email: string, password: string): string {
  const guardian = mockFindGuardianByEmail(email);
  if (!guardian || guardian.password !== password) {
    throw new Error("login-failed");
  }
  writeJson(CURRENT_GUARDIAN_KEY, guardian.id);
  return guardian.id;
}

// A6-1 연결 코드가 맞으면, 이 기기를 그 아이의 보호자 계정에 묶는다.
export function mockSetCurrentGuardianId(guardianId: string): void {
  writeJson(CURRENT_GUARDIAN_KEY, guardianId);
}

export function mockLogout(): void {
  writeJson(CURRENT_GUARDIAN_KEY, null);
}

export function mockCurrentGuardianId(): string | null {
  return readJson<string | null>(CURRENT_GUARDIAN_KEY) ?? null;
}

// A7 "아이 추가", "보호자 화면": 비밀번호를 다시 확인한다.
export function mockVerifyCurrentGuardianPassword(password: string): boolean {
  const id = mockCurrentGuardianId();
  const guardian = readGuardians().find((g) => g.id === id);
  return guardian?.password === password;
}

// A7에서 고른 아이. B1, B2 등 그 뒤 화면이 "지금 보고 있는 아이"를 알 때 쓴다.
export function mockSetCurrentChildId(childId: string): void {
  writeJson(CURRENT_CHILD_KEY, childId);
}

export function mockCurrentChildId(): string | null {
  return readJson<string | null>(CURRENT_CHILD_KEY) ?? null;
}

// E1 "동의 관리": 필수 항목(terms, childData)은 끌 수 없다.
const LOCKED_CONSENTS: ConsentKey[] = ["terms", "childData"];

export function mockGetCurrentGuardianConsents(): ConsentRecord | null {
  const id = mockCurrentGuardianId();
  return readGuardians().find((g) => g.id === id)?.consents ?? null;
}

export function mockSetConsent(key: ConsentKey, agreed: boolean): ConsentRecord {
  if (LOCKED_CONSENTS.includes(key)) {
    throw new Error("이 동의는 끌 수 없어요");
  }
  const id = mockCurrentGuardianId();
  const guardians = readGuardians();
  const guardian = guardians.find((g) => g.id === id);
  if (!guardian) throw new Error("로그인이 필요해요");
  const updated: ConsentRecord = {
    ...guardian.consents,
    [key]: { ...guardian.consents[key], agreed, at: new Date().toISOString() },
  };
  writeGuardians(guardians.map((g) => (g.id === id ? { ...g, consents: updated } : g)));
  return updated;
}

// E1 "탈퇴": 되돌릴 수 없다.
export function mockDeleteCurrentGuardian(): void {
  const id = mockCurrentGuardianId();
  writeGuardians(readGuardians().filter((g) => g.id !== id));
  writeJson(CURRENT_GUARDIAN_KEY, null);
  writeJson(CURRENT_CHILD_KEY, null);
}
