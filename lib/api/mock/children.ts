import type { Child, TeacherLook } from "@/lib/types";
import { readJson, removeByPrefix, writeJson } from "@/lib/api/mock/storage";
import { pinProblem } from "@/lib/rules/pinRules";
import { isAllowedStudentName } from "@/lib/rules/signupValidation";
import { STUDENT_ANIMAL_INFO, type StudentAnimal } from "@/content/students";

const CHILDREN_KEY = "mappin:children";
const SEED_GUARDIAN_ID = "seed-guardian"; // 로그인 없이 쓰던 기존 데모/개발 흐름이 계속 동작하도록 둔 씨앗 아이.

// 아이 비밀번호는 원본을 저장하지 않고 해시만 둔다. 화면과 API 응답에는 hasPin만 나간다.
type StoredChild = Omit<Child, "hasPin"> & { guardianId: string; pinHash: string | null };

// 가짜 API용 단순 해시(FNV-1a). 실제 백엔드는 서버에서 안전한 해시를 쓴다.
function hashPin(childId: string, pin: string): string {
  let h = 0x811c9dc5;
  for (const ch of `${childId}:${pin}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

function seedChild(): StoredChild {
  return {
    id: "child-1",
    nickname: "별빛",
    grade: 5,
    teacher: "boy",
    student: null,
    welcomedAt: null,
    practiceDoneAt: null,
    // 음성 동의(A3)를 아직 만들지 않았을 때부터 있던 자리표시. 실제 신규 가입은 A3에서 받은 값을 쓴다.
    voiceAllowed: true,
    friendsAllowed: false,
    guardianId: SEED_GUARDIAN_ID,
    pinHash: null,
  };
}

function readAll(): StoredChild[] {
  const existing = readJson<StoredChild[]>(CHILDREN_KEY);
  if (existing) return existing;
  const seeded = [seedChild()];
  writeJson(CHILDREN_KEY, seeded);
  return seeded;
}

function writeAll(children: StoredChild[]) {
  writeJson(CHILDREN_KEY, children);
}

function strip({ guardianId, pinHash, ...rest }: StoredChild): Child {
  void guardianId;
  // 예전에 저장된 아이에는 pinHash 칸이 없으므로 문자열인지로 판단한다.
  return { ...rest, hasPin: typeof pinHash === "string" };
}

export function mockAllChildren(): Child[] {
  return readAll().map(strip);
}

export function mockChildrenForGuardian(guardianId: string): Child[] {
  return readAll()
    .filter((c) => c.guardianId === guardianId)
    .map(strip);
}

export function mockGetChild(childId: string): Child {
  const child = readAll().find((c) => c.id === childId);
  if (!child) throw new Error(`알 수 없는 아이 id: ${childId}`);
  return strip(child);
}

export function mockCreateChild(
  guardianId: string,
  input: { nickname: string; teacher: TeacherLook; voiceAllowed: boolean; friendsAllowed: boolean },
): Child {
  const child: StoredChild = {
    id: crypto.randomUUID(),
    nickname: input.nickname,
    grade: 5,
    teacher: input.teacher,
    student: null,
    welcomedAt: null,
    practiceDoneAt: null,
    voiceAllowed: input.voiceAllowed,
    friendsAllowed: input.friendsAllowed,
    guardianId,
    pinHash: null,
  };
  writeAll([...readAll(), child]);
  return strip(child);
}

function updateStored(childId: string, patch: Partial<StoredChild>): Child {
  const all = readAll();
  const next = all.map((c) => (c.id === childId ? { ...c, ...patch } : c));
  writeAll(next);
  return strip(next.find((c) => c.id === childId)!);
}

function updateChild(childId: string, patch: Partial<Omit<Child, "hasPin">>): Child {
  return updateStored(childId, patch);
}

// A8 "좋아요, 시작할래요": 학생은 A10에서 따로 고른다.
export function mockMarkWelcomed(childId: string): Child {
  return updateChild(childId, { welcomedAt: new Date().toISOString() });
}

export function mockMarkPracticeDone(childId: string): Child {
  return updateChild(childId, { practiceDoneAt: new Date().toISOString() });
}

// A10 "이 친구로 할래요": 동물은 한 번 고르면 바꿀 수 없고(409), 이름은 걸러지는 말이면 저장하지 않는다.
export function mockCreateStudent(childId: string, animal: StudentAnimal, name: string): Child {
  if (mockGetChild(childId).student) throw new Error("이미 학생을 골랐어요");
  if (!isAllowedStudentName(name)) throw new Error("이름을 다시 지어 주세요");
  return updateChild(childId, { student: { animal, name: name.trim() } });
}

// 개발 전용: 선생님 모습과 학생 동물을 바로 바꾼다. 학생 이름은 그대로 두고, 처음이면 동물의 예시 이름을 쓴다.
export function mockDevSetCharacters(childId: string, patch: { teacher?: TeacherLook; studentAnimal?: StudentAnimal | null }): Child {
  const child = mockGetChild(childId);
  const next: Partial<Child> = {};
  if (patch.teacher) next.teacher = patch.teacher;
  if (patch.studentAnimal === null) next.student = null;
  else if (patch.studentAnimal) next.student = { animal: patch.studentAnimal, name: child.student?.name ?? STUDENT_ANIMAL_INFO[patch.studentAnimal].exampleName };
  return updateChild(childId, next);
}

// B8 "저장": 학생 이름만 바꾼다. 동물은 그대로이고, 걸러지는 이름은 저장하지 않는다.
export function mockUpdateStudentName(childId: string, name: string): Child {
  const student = mockGetChild(childId).student;
  if (!student) throw new Error("아직 학생을 고르지 않았어요");
  if (!isAllowedStudentName(name)) throw new Error("이름을 다시 지어 주세요");
  return updateChild(childId, { student: { ...student, name: name.trim() } });
}

// B8 "저장": 닉네임을 바꾸면 모든 화면에 바로 반영된다.
export function mockUpdateNickname(childId: string, nickname: string): Child {
  return updateChild(childId, { nickname });
}

// E1 "동의 관리": 음성/친구 동의를 끄면 그 보호자의 모든 아이에게 바로 반영된다 (완료 기준).
export function mockSetChildrenConsentFlags(guardianId: string, patch: Partial<Pick<Child, "voiceAllowed" | "friendsAllowed">>): void {
  const all = readAll();
  const next = all.map((c) => (c.guardianId === guardianId ? { ...c, ...patch } : c));
  writeAll(next);
}

// E1 "자료 삭제": 아이는 남기고 수업/쪽지시험 자료만 지운다 (다른 모듈에서 처리).
// E1 "탈퇴": 보호자의 아이를 모두 지운다. 되돌릴 수 없다.
export function mockDeleteChildrenForGuardian(guardianId: string): string[] {
  const all = readAll();
  const removedIds = all.filter((c) => c.guardianId === guardianId).map((c) => c.id);
  writeAll(all.filter((c) => c.guardianId !== guardianId));
  return removedIds;
}

// A7-2: 비밀번호를 정한다(원본은 저장하지 않는다). 약한 번호는 거절한다.
export function mockSetChildPin(childId: string, pin: string): Child {
  const problem = pinProblem(pin);
  if (problem) throw new Error(problem);
  return updateStored(childId, { pinHash: hashPin(childId, pin) });
}

// A7-1: 맞는지만 알려준다. 비밀번호가 없는 아이는 항상 false.
export function mockVerifyChildPin(childId: string, pin: string): boolean {
  const child = readAll().find((c) => c.id === childId);
  if (!child || typeof child.pinHash !== "string") return false;
  return child.pinHash === hashPin(childId, pin);
}

// E1 "기기 연결 코드 받기" / A6-1 "연결하기". 코드는 6자리, 10분, 한 번만 쓰고, 새로 받으면 앞의 코드는 못 쓴다.
const CONNECT_CODES_KEY = "mappin:connect-codes";
const CONNECT_CODE_MINUTES = 10;

type ConnectCodeRecord = { code: string; childId: string; expiresAt: string };

function readCodes(): ConnectCodeRecord[] {
  return readJson<ConnectCodeRecord[]>(CONNECT_CODES_KEY) ?? [];
}

export function mockCreateConnectCode(childId: string): { code: string; expiresAt: string } {
  mockGetChild(childId);
  const code = String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
  const expiresAt = new Date(Date.now() + CONNECT_CODE_MINUTES * 60_000).toISOString();
  const others = readCodes().filter((r) => r.childId !== childId);
  writeJson(CONNECT_CODES_KEY, [...others, { code, childId, expiresAt }]);
  return { code, expiresAt };
}

// 맞으면 그 아이와 보호자를 알려 주고 코드를 지운다. 틀렸는지 지났는지는 구분하지 않는다.
export function mockConsumeConnectCode(code: string): { child: Child; guardianId: string } | null {
  const record = readCodes().find((r) => r.code === code);
  if (!record || new Date(record.expiresAt).getTime() < Date.now()) return null;
  const stored = readAll().find((c) => c.id === record.childId);
  if (!stored) return null;
  writeJson(CONNECT_CODES_KEY, readCodes().filter((r) => r !== record && r.code !== code));
  return { child: strip(stored), guardianId: stored.guardianId };
}

// 개발 전용: 이 기기에 저장된 가짜 데이터를 모두 지워 처음부터 다시 시작한다.
export function mockDevReset(): void {
  removeByPrefix("mappin:");
}
