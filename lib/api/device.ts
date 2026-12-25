// 이 기기에만 남기는 기록. 로그인 전이라 서버에 아무것도 보내지 않는다 (docs/screens.md A0 "저장").
import { readJson, writeJson } from "@/lib/api/mock/storage";

const OPENING_SEEN_KEY = "mappin:device:openingSeenAt";

/** 오프닝을 끝까지 본 시각(ISO). 본 적이 없으면 null */
export function getOpeningSeenAt(): string | null {
  return readJson<string>(OPENING_SEEN_KEY);
}

/** 이미 기록이 있으면 처음 본 시각을 그대로 둔다 */
export function markOpeningSeen(now: Date = new Date()): string {
  const existing = getOpeningSeenAt();
  if (existing) return existing;
  const at = now.toISOString();
  writeJson(OPENING_SEEN_KEY, at);
  return at;
}
