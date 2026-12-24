import { describe, expect, it } from "vitest";
import { getOpeningSeenAt, markOpeningSeen } from "@/lib/api/device";

describe("이 기기의 오프닝 기록", () => {
  it("처음에는 본 적이 없고, 기록하면 시각이 남는다", () => {
    expect(getOpeningSeenAt()).toBeNull();
    const at = markOpeningSeen(new Date("2026-12-24T00:00:00.000Z"));
    expect(at).toBe("2026-12-24T00:00:00.000Z");
    expect(getOpeningSeenAt()).toBe(at);
  });

  it("다시 기록해도 처음 본 시각이 바뀌지 않는다", () => {
    const first = getOpeningSeenAt();
    expect(markOpeningSeen(new Date("2027-01-01T00:00:00.000Z"))).toBe(first);
  });
});
