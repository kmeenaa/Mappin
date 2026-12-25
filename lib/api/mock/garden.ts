import type { Garden } from "@/lib/types";
import { readJson, writeJson } from "@/lib/api/mock/storage";
import { mockToday } from "@/lib/api/mock/clock";
import { flowerStageFor, WATER_TO_BLOOM } from "@/lib/rules/garden";

// 화단 (docs/screens.md B2, PRD 3-10). 온 날마다 물 1번. 홈에 들어온 날은 물뿌리개를 누르지 않아도 저장되고,
// 누르지 않은 날은 다음에 들어올 때 물을 준 것으로 꽃에 반영한다.
type StoredGarden = {
  waterCount: number; // 꽃에 반영된 물 횟수 (0이면 새 씨앗)
  lastDay: string | null; // 마지막으로 들어온 날
  todayWatered: boolean; // lastDay에 물뿌리개를 눌러 이미 반영했는가
  bloomed: string[];
};

const key = (childId: string) => `mappin:garden:${childId}`;

function read(childId: string): StoredGarden {
  return readJson<StoredGarden>(key(childId)) ?? { waterCount: 0, lastDay: null, todayWatered: false, bloomed: [] };
}

// 물 한 번을 반영한다. 꽃이 핀 뒤 처음 반영하는 물은 새 씨앗의 첫 물이다.
function applyWater(state: StoredGarden, day: string): StoredGarden {
  const base = state.waterCount >= WATER_TO_BLOOM ? 0 : state.waterCount;
  const waterCount = base + 1;
  return { ...state, waterCount, bloomed: waterCount >= WATER_TO_BLOOM ? [...state.bloomed, day] : state.bloomed };
}

function toGarden(state: StoredGarden, canWaterToday: boolean): Garden {
  return {
    current: { waterCount: state.waterCount, stage: flowerStageFor(state.waterCount) },
    bloomed: state.bloomed.map((bloomedOn) => ({ bloomedOn })),
    canWaterToday,
  };
}

// 핀 꽃의 날짜들 (편지 조건 확인용). 오늘을 온 날로 저장하지 않는다.
export function mockBloomedDays(childId: string): string[] {
  return read(childId).bloomed;
}

// 홈에 들어올 때 부른다. 오늘 처음이면 오늘을 "온 날"로 저장하고 물을 줄 수 있다고 알려 준다.
// 같은 날 다시 부르면 물을 줄 수 없다고 답한다(같은 날 두 번 안내하지 않는다).
export function mockGetGarden(childId: string): Garden {
  const today = mockToday();
  let state = read(childId);
  if (state.lastDay === today) return toGarden(state, false);
  // 지난번에 들어온 날 물을 주지 않았다면 이번에 물을 준 것으로 반영한다.
  if (state.lastDay && !state.todayWatered) state = applyWater(state, state.lastDay);
  // 꽃이 핀 다음 날은 새 씨앗이 시작된다.
  if (state.waterCount >= WATER_TO_BLOOM) state = { ...state, waterCount: 0 };
  state = { ...state, lastDay: today, todayWatered: false };
  writeJson(key(childId), state);
  return toGarden(state, true);
}

// 하루에 한 번만 자란다. 두 번째는 아무것도 바꾸지 않고 지금 화단을 그대로 돌려준다.
export function mockWaterGarden(childId: string): Garden {
  const today = mockToday();
  let state = read(childId);
  if (state.lastDay !== today) {
    mockGetGarden(childId);
    state = read(childId);
  }
  if (state.todayWatered) return toGarden(state, false);
  state = { ...applyWater(state, today), todayWatered: true };
  writeJson(key(childId), state);
  return toGarden(state, false);
}
