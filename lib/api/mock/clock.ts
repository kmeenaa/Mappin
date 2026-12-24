import { readJson, writeJson } from "@/lib/api/mock/storage";

const OFFSET_KEY = "mappin:mockDayOffset";

// 실제 백엔드에서는 서버의 한국 시간을 쓴다 (8-3). mock은 이 기기 시계에 날짜 건너뛰기만큼 더한다.
function getOffsetDays(): number {
  return readJson<number>(OFFSET_KEY) ?? 0;
}

export function mockNow(): Date {
  const now = new Date();
  now.setDate(now.getDate() + getOffsetDays());
  return now;
}

export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function mockToday(): string {
  return toIsoDate(mockNow());
}

// T1 전용: 날짜를 건너뛴다 (docs/screens.md T1, 8-2 "/dev/students/{id}/skip-days").
export function mockAdvanceDays(days: number): Date {
  writeJson(OFFSET_KEY, getOffsetDays() + days);
  return mockNow();
}
