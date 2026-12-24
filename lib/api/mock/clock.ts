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

// 실제 백엔드에 연결했을 때, 아직 가짜 데이터인 이번 주 계획도 서버의 오늘을 따르게 한다.
export function mockSyncToday(today: string): void {
  const device = new Date(`${toIsoDate(new Date())}T00:00:00`);
  const days = Math.round((new Date(`${today}T00:00:00`).getTime() - device.getTime()) / 86_400_000);
  writeJson(OFFSET_KEY, days);
}

// T1 전용: 날짜를 건너뛴다 (docs/screens.md T1, 8-2 "/dev/students/{id}/skip-days").
export function mockAdvanceDays(days: number): Date {
  writeJson(OFFSET_KEY, getOffsetDays() + days);
  return mockNow();
}
