// 백엔드에 아직 없는 것(로그인한 아이, 수업 단계)을 이 기기에 적어 두고 백엔드의 id와 잇는다.

import type { LessonStep } from "@/lib/types";
import { BASE_URL } from "@/lib/api/backend/request";
import { readJson, writeJson } from "@/lib/api/mock/storage";

// 로컬 서버와 배포 서버의 id가 섞이지 않게 서버 주소를 열쇠에 넣는다.
const STUDENTS_KEY = `mappin:http:${BASE_URL}:students`;
const STEPS_KEY = `mappin:http:${BASE_URL}:steps`;

function put<T>(key: string, id: string, value: T): void {
  writeJson(key, { ...readJson<Record<string, T>>(key), [id]: value });
}

export function studentIdOf(childId: string): number | null {
  return readJson<Record<string, number>>(STUDENTS_KEY)?.[childId] ?? null;
}

export function linkStudent(childId: string, studentId: number): void {
  put(STUDENTS_KEY, childId, studentId);
}

export function childIdOf(studentId: number): string {
  const found = Object.entries(readJson<Record<string, number>>(STUDENTS_KEY) ?? {}).find(([, id]) => id === studentId);
  return found?.[0] ?? String(studentId);
}

export function stepOf(sessionId: string): LessonStep | null {
  return readJson<Record<string, LessonStep>>(STEPS_KEY)?.[sessionId] ?? null;
}

export function saveStep(sessionId: string, step: LessonStep): void {
  put(STEPS_KEY, sessionId, step);
}
