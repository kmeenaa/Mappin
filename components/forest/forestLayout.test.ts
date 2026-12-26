import { describe, expect, it } from "vitest";
import type { ForestUnit, LessonNode } from "@/lib/types";
import { SPOT, computeForestLayout, forestStandPoints, lessonShortName } from "@/components/forest/forestLayout";

const node = (order: number): LessonNode => ({
  lessonId: `l${order}`,
  order,
  title: `${order}차시. 이름`,
  tree: "none",
  grewToday: false,
  nextQuizDate: null,
  dueQuizId: null,
});
const locked = (id: string, semester: "5-1" | "5-2" = "5-1"): ForestUnit => ({
  unitId: id, order: 1, title: id, semester, locked: true, treeType: "forest", nodes: [],
});
const open = (id: string, count: number, semester: "5-1" | "5-2" = "5-1"): ForestUnit => ({
  unitId: id, order: 4, title: id, semester, locked: false, treeType: "forest", nodes: Array.from({ length: count }, (_, i) => node(i + 1)),
});

describe("computeForestLayout", () => {
  it("잠긴 단원 띠는 104 간격, 열린 단원 띠는 20 더 띄운다", () => {
    const l = computeForestLayout([locked("a"), locked("b"), locked("c"), open("d", 7)]);
    expect(l.bands.map((b) => b.y)).toEqual([230, 334, 438, 562]);
    expect(l.bands[3].height).toBe(120);
  });

  it("차시 원은 왼-가운데-오른-가운데로 지그재그, 세로 112 간격", () => {
    const l = computeForestLayout([open("d", 5)]);
    expect(l.spots.map((s) => s.cx)).toEqual([322, 512, 702, 512, 322]);
    expect(l.spots[0].top).toBe(230 + 20 + 306);
    expect(l.spots[1].top - l.spots[0].top).toBe(112);
  });

  it("학기가 바뀌면 줄을 하나 긋고 96 아래에서 다음 단원이 시작한다", () => {
    const l = computeForestLayout([open("d", 7), locked("e", "5-2")]);
    expect(l.dividers).toHaveLength(1);
    expect(l.dividers[0].semester).toBe("5-2");
    expect(l.bands[1].y - l.dividers[0].y).toBe(96);
    expect(l.height).toBeGreaterThan(l.bands[1].y + 96);
  });

  it("튜토리얼 자리는 처음 열린 단원 띠 아래에만 있다", () => {
    expect(computeForestLayout([locked("a")]).tutorial).toBeNull();
    const l = computeForestLayout([locked("a"), open("d", 3)]);
    expect(l.tutorial).toEqual({ x: 140, y: l.bands[1].y + 152 });
  });

  it("흙길은 카드 뒤를 지나가지 않고 카드 사이 빈 곳만 잇는다", () => {
    const l = computeForestLayout([locked("a"), locked("b"), open("d", 3)]);
    expect(l.roadSegments.length).toBeGreaterThanOrEqual(3);
    for (const seg of l.roadSegments) {
      for (const p of seg) {
        for (const b of l.bands) expect(p.y > b.y + 0.001 && p.y < b.y + b.height - 0.001).toBe(false);
      }
    }
    // 첫 길은 입구 팻말 아래에서 시작해 첫 카드 위에서 끝난다. 카드에 닿을 때는 곧게 들어간다
    expect(l.roadSegments[0][0].y).toBe(190);
    const end = l.roadSegments[0].at(-1)!;
    expect(end.y).toBeCloseTo(l.bands[0].y, 5);
    expect(end.x).toBeCloseTo(512, 5);
  });
});

describe("forestStandPoints", () => {
  it("선생님은 원 왼쪽, 학생은 원 오른쪽에 선다", () => {
    const [s] = computeForestLayout([open("d", 1)]).spots;
    const p = forestStandPoints(s);
    expect(p.teacher.x).toBeLessThan(s.left);
    expect(p.student.x).toBeGreaterThan(s.left + SPOT);
  });
});

describe("lessonShortName", () => {
  it("차시 번호를 뗀다", () => {
    expect(lessonShortName("5차시. 배설")).toBe("배설");
    expect(lessonShortName("배설")).toBe("배설");
  });
});
