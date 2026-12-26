// 백엔드에 아직 없는 수업 단계를 이 기기에 적어 둔다.

import type { LessonStep } from "@/lib/types";
import { BASE_URL } from "@/lib/api/backend/config";
import { readJson, writeJson } from "@/lib/api/mock/storage";

// 로컬 서버와 배포 서버의 id가 섞이지 않게 서버 주소를 열쇠에 넣는다.
const STEPS_KEY = `mappin:http:${BASE_URL}:steps`;

export function stepOf(sessionId: string): LessonStep | null {
  return readJson<Record<string, LessonStep>>(STEPS_KEY)?.[sessionId] ?? null;
}

export function saveStep(sessionId: string, step: LessonStep): void {
  writeJson(STEPS_KEY, { ...readJson<Record<string, LessonStep>>(STEPS_KEY), [sessionId]: step });
}
