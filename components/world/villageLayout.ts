import type { Bloom } from "@/lib/types";
import type { Prop, StagePoint } from "@/components/world/islandLayout";

// 단원 지도(B1)의 마을 장면 배치 (도화지 좌표, Figma B1 기준). 말뚝 번호와 위치는 화면이 갖고 있고,
// 여기에는 땅 모양, 길, 나무, 구역 랜드마크, 꽃 모양만 둔다.

// 연습(0)부터 7차시까지 말뚝 밑을 지나 보건소로 가는 흙길
export const VILLAGE_PATH: StagePoint[] = [
  [64, 688],
  [130, 664],
  [290, 634],
  [450, 566],
  [410, 480],
  [360, 436],
  [420, 380],
  [500, 346],
  [580, 372],
  [660, 394],
  [740, 336],
  [770, 294],
  [720, 236],
  [650, 196],
  [760, 150],
  [880, 140],
].map(([x, y]) => ({ x, y }));

// 말뚝마다 넓게 깔리는 흙 자리
export const VILLAGE_PADS: { at: StagePoint; r: number }[] = [
  { at: { x: 130, y: 664 }, r: 52 },
  { at: { x: 290, y: 634 }, r: 52 },
  { at: { x: 450, y: 566 }, r: 52 },
  { at: { x: 360, y: 436 }, r: 70 },
  { at: { x: 500, y: 346 }, r: 52 },
  { at: { x: 660, y: 394 }, r: 52 },
  { at: { x: 770, y: 294 }, r: 52 },
  { at: { x: 650, y: 196 }, r: 52 },
];

// 풀밭의 살짝 어두운 무늬
export const VILLAGE_PATCHES: { at: StagePoint; rx: number; ry: number }[] = [
  { at: { x: 240, y: 215 }, rx: 128, ry: 92 },
  { at: { x: 620, y: 505 }, rx: 100, ry: 78 },
  { at: { x: 880, y: 395 }, rx: 96, ry: 76 },
];

export const VILLAGE_LANDMARK: Prop = {
  model: "first-aid-clinic-web",
  at: { x: 880, y: 150 },
  width: 118,
};

export const VILLAGE_SCENERY: Prop[] = [
  { model: "big-forest-tree-web", at: { x: 52, y: 140 }, height: 96 },
  { model: "big-forest-tree-web", at: { x: 60, y: 300 }, height: 96 },
  { model: "big-forest-tree-web", at: { x: 56, y: 450 }, height: 92 },
  { model: "big-forest-tree-web", at: { x: 84, y: 596 }, height: 90 },
  { model: "big-forest-tree-web", at: { x: 250, y: 350 }, height: 104 },
  { model: "big-forest-tree-web", at: { x: 460, y: 140 }, height: 84 },
  { model: "big-forest-tree-web", at: { x: 558, y: 120 }, height: 96 },
  { model: "big-forest-tree-web", at: { x: 958, y: 240 }, height: 98 },
  { model: "big-forest-tree-web", at: { x: 976, y: 548 }, height: 94 },
  { model: "big-forest-tree-web", at: { x: 558, y: 724 }, height: 94 },
  { model: "big-forest-tree-web", at: { x: 440, y: 748 }, height: 74 },
  { model: "small-forest-tree-web", at: { x: 600, y: 278 }, height: 66 },
  { model: "small-forest-tree-web", at: { x: 840, y: 505 }, height: 74 },
  { model: "small-forest-tree-web", at: { x: 912, y: 110 }, height: 70 },
  { model: "green-bush-web", at: { x: 108, y: 78 }, width: 46 },
  { model: "garden-flowers-web", at: { x: 380, y: 206 }, width: 26 },
  { model: "garden-flowers-web", at: { x: 820, y: 196 }, width: 26 },
  { model: "garden-flowers-web", at: { x: 540, y: 456 }, width: 26 },
  { model: "garden-flowers-web", at: { x: 720, y: 446 }, width: 26 },
];

// 꽃 단계 -> 모델. 빈 흙은 모델 없이 흙더미만 그린다. 꽃 종류는 단원마다 1종(프로토타입은 별꽃).
export const FLOWER_STAGES: Record<
  Exclude<Bloom, "none">,
  { model: string; height: number }
> = {
  sprout: { model: "flower-stella-stage1", height: 32 },
  bud: { model: "flower-stella-stage2", height: 46 },
  half: { model: "flower-stella-stage3", height: 54 },
  full: { model: "flower-stella-stage4", height: 62 },
};

export const FLOWER_BASE = "/models/garden";
