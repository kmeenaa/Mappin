import type { ForestUnit, LessonNode } from "@/lib/types";

// B1 숲의 자리 계산 (Figma 76:1643, 폭 1024). 세로로 긴 길 위에 단원 띠와 차시 자리가 이어진다.
export const FOREST_W = 1024;
export const ENTRANCE = { x: 412, y: 80, width: 200, height: 110 };
export const ROAD_X = 512;

export const SPOT = 116; // 차시 원 지름
/** 차시 자리 위쪽에서 흙(나무 밑동) 가운데까지. 길이 흙 가운데를 지나가게 한다 */
export const SOIL_OFFSET = 90;
const SPOT_STEP = 112;
const SPOT_XS = [322, 512, 702, 512]; // 원 중심 x: 왼, 가운데, 오른, 가운데
const FIRST_UNIT_Y = 230;
const LOCKED_H = 72;
const LOCKED_STEP = 104;
const OPEN_GAP = 20; // 열린 단원 띠 앞에 더 두는 간격
const OPEN_H = 120;
const OPEN_BAND = { x: 182, width: 660 };
const TUTORIAL_OFFSET = 152;
const FIRST_SPOT_OFFSET = 306;
const DIVIDER_AFTER_SPOT = 102; // 마지막 원 위쪽에서 학기 줄까지
const AFTER_DIVIDER = 96; // 학기 줄 아래에서 길이 부드럽게 꺾여 들어올 자리
const TAIL = 120;
const ROAD_STRAIGHT = 22; // 카드 앞뒤로 길이 곧게 뻗는 길이
const ROAD_STEPS = 24; // 길을 잇는 점의 촘촘함

export type Point = { x: number; y: number };

export type ForestBand = {
  unit: ForestUnit;
  y: number;
  height: number;
  x: number;
  width: number;
};

export type ForestSpot = {
  node: LessonNode;
  unitId: string;
  /** 원의 왼쪽 위 */
  left: number;
  top: number;
  /** 원의 중심 */
  cx: number;
  cy: number;
};

export type ForestDivider = { y: number; semester: "5-1" | "5-2" };

export type ForestLayout = {
  height: number;
  bands: ForestBand[];
  spots: ForestSpot[];
  dividers: ForestDivider[];
  /** 열린 단원 가운데 처음 것 아래에 놓는 "튜토리얼 다시 보기" 자리 */
  tutorial: Point | null;
  /** 학기를 바꾸는 단추가 이동할 세로 위치 */
  semesterY: Partial<Record<"5-1" | "5-2", number>>;
  /** 흙길: 카드 사이 빈 곳마다 이어지는 점들 (카드 뒤는 지나가지 않는다) */
  roadSegments: Point[][];
};

export function computeForestLayout(units: ForestUnit[]): ForestLayout {
  const bands: ForestBand[] = [];
  const spots: ForestSpot[] = [];
  const dividers: ForestDivider[] = [];
  const semesterY: ForestLayout["semesterY"] = {};
  const through: Point[] = [{ x: ROAD_X, y: ENTRANCE.y + ENTRANCE.height }];
  let tutorial: Point | null = null;

  let cursor = FIRST_UNIT_Y;
  let prevSemester: ForestUnit["semester"] | null = null;
  let prevEnd = cursor;

  for (const unit of units) {
    if (prevSemester !== null && unit.semester !== prevSemester) {
      dividers.push({ y: prevEnd, semester: unit.semester });
      cursor = prevEnd + AFTER_DIVIDER;
    }
    if (semesterY[unit.semester] === undefined) {
      semesterY[unit.semester] = prevSemester === null ? 0 : cursor - 90;
    }
    prevSemester = unit.semester;

    if (unit.locked) {
      bands.push({ unit, y: cursor, height: LOCKED_H, x: OPEN_BAND.x, width: OPEN_BAND.width });
      // 카드 위아래에서는 길이 곧게 들어가고 나오게 한다(카드 가장자리에서 반듯하게 잘리도록)
      through.push({ x: ROAD_X, y: cursor - ROAD_STRAIGHT }, { x: ROAD_X, y: cursor + LOCKED_H + ROAD_STRAIGHT });
      prevEnd = cursor + LOCKED_H + 10;
      cursor += LOCKED_STEP;
      continue;
    }

    const bandY = cursor + OPEN_GAP;
    bands.push({ unit, y: bandY, height: OPEN_H, x: OPEN_BAND.x, width: OPEN_BAND.width });
    through.push({ x: ROAD_X, y: bandY - ROAD_STRAIGHT }, { x: ROAD_X, y: bandY + OPEN_H + ROAD_STRAIGHT });
    if (tutorial === null) tutorial = { x: 140, y: bandY + TUTORIAL_OFFSET };

    let top = bandY + FIRST_SPOT_OFFSET;
    unit.nodes.forEach((node, i) => {
      const cx = SPOT_XS[i % SPOT_XS.length];
      const cy = top + SPOT / 2;
      spots.push({ node, unitId: unit.unitId, left: cx - SPOT / 2, top, cx, cy });
      through.push({ x: cx, y: top + SOIL_OFFSET });
      top += SPOT_STEP;
    });
    const lastTop = top - SPOT_STEP;
    prevEnd = unit.nodes.length > 0 ? lastTop + DIVIDER_AFTER_SPOT : bandY + OPEN_H + 20;
    cursor = prevEnd + 30;
  }

  const height = Math.max(cursor, prevEnd) + TAIL;
  return { height, bands, spots, dividers, tutorial, semesterY, roadSegments: roadSegments(through, bands) };
}

// 지나갈 점들을 세로 접선으로 부드럽게 이어 촘촘한 점으로 만든다.
function sampleRoad(points: Point[]): Point[] {
  // 각 점에서 길이 향하는 방향: 앞뒤 점을 잇는 방향. 카드 앞뒤 점은 위아래로 나란해서 길이 곧게 들어간다.
  const dir = points.map((p, i) => {
    // 카드 앞뒤의 점(길 가운데에 위아래로 나란한 점)은 반드시 세로로 지나간다
    const sideways = (q?: Point) => q !== undefined && q.x === ROAD_X;
    if (p.x === ROAD_X && (sideways(points[i - 1]) || sideways(points[i + 1]))) {
      const down = sideways(points[i + 1]) ? points[i + 1].y > p.y : p.y > points[i - 1].y;
      return { x: 0, y: down ? 1 : -1 };
    }
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  });
  const out: Point[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const reach = Math.hypot(b.x - a.x, b.y - a.y) * 0.4;
    const c1 = { x: a.x + dir[i - 1].x * reach, y: a.y + dir[i - 1].y * reach };
    const c2 = { x: b.x - dir[i].x * reach, y: b.y - dir[i].y * reach };
    for (let k = 1; k <= ROAD_STEPS; k++) {
      const t = k / ROAD_STEPS;
      const u = 1 - t;
      out.push({
        x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x,
        y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y,
      });
    }
  }
  return out;
}

// 흙길을 카드(단원 띠) 사이 빈 곳만 남기고 자른다. 카드 가장자리에서 정확히 끝난다.
export function roadSegments(through: Point[], bands: Pick<ForestBand, "y" | "height">[]): Point[][] {
  const inside = (y: number) => bands.some((b) => y > b.y && y < b.y + b.height);
  // a와 b 사이에 있는 카드 가장자리(위나 아래 변)의 점
  const edgeAt = (a: Point, b: Point): Point => {
    const lo = Math.min(a.y, b.y);
    const hi = Math.max(a.y, b.y);
    const edges = bands.flatMap((bd) => [bd.y, bd.y + bd.height]).filter((y) => y >= lo && y <= hi);
    const edgeY = edges[0] ?? b.y;
    const t = (edgeY - a.y) / (b.y - a.y || 1);
    return { x: a.x + (b.x - a.x) * t, y: edgeY };
  };
  const samples = sampleRoad(through);
  const result: Point[][] = [];
  let current: Point[] = [];
  samples.forEach((pt, i) => {
    const prev = samples[i - 1];
    const here = inside(pt.y);
    const was = prev ? inside(prev.y) : false;
    if (!here) {
      if (was) current = [edgeAt(prev, pt)]; // 카드를 지나 다시 나왔다
      current.push(pt);
    } else if (!was && current.length > 0) {
      current.push(edgeAt(prev, pt)); // 카드에 닿았다
      result.push(current);
      current = [];
    }
  });
  if (current.length > 1) result.push(current);
  return result.filter((seg) => seg.length > 1);
}

// 학생과 선생님(나)이 서 있는 자리: 포커스 차시 원 왼쪽 (Figma: 학생 틀 120×155 @ (x-130, y-50), 선생님 91×123 @ (x-220, y-40))
export function forestStandPoints(spot: ForestSpot): { student: Point; teacher: Point; bubble: Point } {
  return {
    student: { x: spot.left - 70, y: spot.top + 105 },
    teacher: { x: spot.left - 174, y: spot.top + 83 },
    bubble: { x: spot.left - 200, y: spot.top - 90 },
  };
}

// "5차시. 배설" -> "배설"
export function lessonShortName(title: string): string {
  return title.replace(/^\d+차시\.\s*/, "");
}
