import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mockApi } from "@/lib/api/mock";

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: new Date("2026-12-31T10:00:00"), shouldAdvanceTime: true });
});
afterEach(() => vi.useRealTimers());

it("날짜를 건너뛰면 오늘 날짜도 함께 넘어간다", async () => {
  expect(await mockApi.getToday("1")).toBe("2026-12-31");
  await mockApi.devSkipDays(1);
  expect(await mockApi.getToday("1")).toBe("2027-01-01");
});
