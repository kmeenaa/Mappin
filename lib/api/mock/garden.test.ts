import { beforeEach, describe, expect, it } from "vitest";
import { mockGetGarden, mockWaterGarden } from "@/lib/api/mock/garden";
import { mockDevSkipDays } from "@/lib/api/mock/quizFlow";

describe("화단", () => {
  beforeEach(() => localStorage.clear());

  it("처음 들어오면 씨앗이고 물을 줄 수 있다", () => {
    const g = mockGetGarden("c1");
    expect(g.current).toEqual({ waterCount: 0, stage: "seed" });
    expect(g.canWaterToday).toBe(true);
    expect(g.bloomed).toEqual([]);
  });

  it("같은 날 다시 들어오면 안내하지 않는다", () => {
    expect(mockGetGarden("c1").canWaterToday).toBe(true);
    expect(mockGetGarden("c1").canWaterToday).toBe(false);
  });

  it("물을 주면 한 단계 자라고, 같은 날 두 번 자라지 않는다", () => {
    mockGetGarden("c1");
    const first = mockWaterGarden("c1");
    expect(first.current.waterCount).toBe(1);
    expect(first.canWaterToday).toBe(false);
    expect(mockWaterGarden("c1").current.waterCount).toBe(1);
    expect(mockGetGarden("c1").current.waterCount).toBe(1);
  });

  it("누르지 않고 지나간 날은 다음에 들어올 때 물을 준 것으로 반영한다", () => {
    mockGetGarden("c1"); // 오늘 왔지만 누르지 않음
    expect(mockGetGarden("c1").current.waterCount).toBe(0);
    mockDevSkipDays(1);
    const next = mockGetGarden("c1");
    expect(next.current.waterCount).toBe(1);
    expect(next.canWaterToday).toBe(true);
  });

  it("오지 않은 날은 꽃이 그대로 있다", () => {
    mockGetGarden("c1");
    mockWaterGarden("c1");
    mockDevSkipDays(10);
    expect(mockGetGarden("c1").current.waterCount).toBe(1);
  });

  it("7번째 물에 꽃이 피고, 그다음 날 새 씨앗이 시작된다", () => {
    for (let i = 0; i < 7; i++) {
      mockGetGarden("c1");
      const g = mockWaterGarden("c1");
      if (i === 6) {
        expect(g.current).toEqual({ waterCount: 7, stage: "bloom" });
        expect(g.bloomed).toHaveLength(1);
      }
      mockDevSkipDays(1);
    }
    const g = mockGetGarden("c1");
    expect(g.bloomed).toHaveLength(1);
    expect(g.current).toEqual({ waterCount: 0, stage: "seed" });
    const watered = mockWaterGarden("c1");
    expect(watered.current).toEqual({ waterCount: 1, stage: "seed" });
    expect(watered.bloomed).toHaveLength(1);
  });
});
