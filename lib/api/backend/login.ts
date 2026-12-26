// 이 기기의 로그인 토큰과 지금 보고 있는 아이. 비밀번호는 기기에 저장하지 않는다 (docs/screens.md A2).

import { BASE_URL } from "@/lib/api/backend/config";
import { readJson, removeJson, writeJson } from "@/lib/api/mock/storage";

// 로컬 서버와 배포 서버의 로그인이 섞이지 않게 서버 주소를 열쇠에 넣는다.
const TOKEN_KEY = `mappin:http:${BASE_URL}:token`;
const CHILD_KEY = `mappin:http:${BASE_URL}:child`;

export function loginToken(): string | null {
  return readJson<string>(TOKEN_KEY);
}

export function currentChildId(): string | null {
  return loginToken() ? readJson<string>(CHILD_KEY) : null;
}

export function saveCurrentChild(childId: string): void {
  writeJson(CHILD_KEY, childId);
}

// 다른 계정으로 바꿔 로그인할 수 있으므로 고른 아이는 비운다.
export function saveLogin(token: string): void {
  writeJson(TOKEN_KEY, token);
  removeJson(CHILD_KEY);
}

export function clearLogin(): void {
  removeJson(TOKEN_KEY);
  removeJson(CHILD_KEY);
}
