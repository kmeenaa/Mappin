import { readJson, writeJson } from "@/lib/api/mock/storage";

// A4 보호자 확인. 실제 문자는 보내지 않고, 000000이면 항상 성공한다 (docs/screens.md A4 "가짜 데이터").
const KEY = "mappin:phoneVerify";
const CODE_TTL_MS = 3 * 60 * 1000; // 남은 시간 3분
const MAX_ATTEMPTS = 5;
const FAKE_CODE = "000000";

type PendingVerify = { phone: string; sentAt: number; attempts: number };

export function mockRequestPhoneCode(phone: string): void {
  writeJson<PendingVerify>(KEY, { phone, sentAt: Date.now(), attempts: 0 });
}

export function mockVerifyPhoneCode(code: string): { success: boolean; expired: boolean; attemptsLeft: number } {
  const pending = readJson<PendingVerify>(KEY);
  if (!pending) return { success: false, expired: true, attemptsLeft: 0 };

  const expired = Date.now() - pending.sentAt > CODE_TTL_MS;
  if (expired) return { success: false, expired: true, attemptsLeft: 0 };

  if (code === FAKE_CODE) {
    writeJson(KEY, null);
    return { success: true, expired: false, attemptsLeft: MAX_ATTEMPTS };
  }

  const attempts = pending.attempts + 1;
  const attemptsLeft = Math.max(0, MAX_ATTEMPTS - attempts);
  if (attempts >= MAX_ATTEMPTS) {
    writeJson(KEY, null); // 5번 틀리면 새 번호를 받게 한다.
    return { success: false, expired: true, attemptsLeft: 0 };
  }
  writeJson(KEY, { ...pending, attempts });
  return { success: false, expired: false, attemptsLeft };
}
