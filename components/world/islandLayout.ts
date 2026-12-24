// 홈 과학 섬(B0)의 3D 장면 배치. 화면은 1024x768 도화지 좌표(Figma)로 말하고,
// 여기서 3D 좌표로 바꾼다. 직교 카메라라서 도화지의 한 점이 땅 위의 한 점과 정확히 겹친다.
export const STAGE_W = 1024;
export const STAGE_H = 768;
export const TILT = (25 * Math.PI) / 180; // 카메라가 땅을 내려다보는 각도
export const SIN = Math.sin(TILT);
export const COS = Math.cos(TILT);

export type StagePoint = { x: number; y: number };

// 도화지 좌표 -> 월드 좌표. 땅(y=0) 위의 점이다.
// tilt는 장면마다 다른 카메라 각도(라디안). 섬 지도는 기본값을 쓴다.
export function toWorld(point: StagePoint, height = 0, tilt = TILT): [number, number, number] {
  return [point.x - STAGE_W / 2, height, (point.y - STAGE_H / 2) / Math.sin(tilt)];
}

// 화면에서 보이는 높이(px) -> 월드 높이. 기울어진 카메라에서는 높이가 COS만큼 줄어 보인다.
export function screenHeight(px: number, tilt = TILT): number {
  return px / Math.cos(tilt);
}

// 섬 둘레 (시안의 섬 그림에서 딴 윤곽선, 도화지 좌표, 시계 방향)
export const ISLAND_OUTLINE: StagePoint[] = [
  [745, 425], [704, 469], [694, 506], [686, 544], [676, 584], [661, 623], [638, 658], [608, 688], [572, 710], [532, 726],
  [492, 736], [451, 742], [410, 745], [368, 746], [326, 744], [281, 740], [235, 733], [187, 720], [141, 699], [100, 668],
  [72, 625], [60, 575], [59, 524], [66, 475], [79, 430], [89, 388], [89, 344], [88, 296], [102, 252], [128, 213],
  [160, 180], [204, 161], [245, 145], [288, 135], [330, 130], [370, 129], [410, 131], [449, 132], [490, 132], [534, 132],
  [581, 134], [632, 141], [680, 160], [721, 191], [745, 228], [758, 262], [763, 318], [746, 386],
].map(([x, y]) => ({ x, y }));

// 구역(대단원) 순서 -> 놓을 랜드마크와 자리. 이름은 데이터에서 오고, 여기에는 모양과 자리만 둔다.
export type Landmark = {
  model: string;
  at: StagePoint;
  width?: number; // 화면에서 보이는 가로(px)
  height?: number; // 화면에서 보이는 세로(px)
  rotationY?: number;
};

export const LANDMARKS: Record<number, Landmark> = {
  1: { model: "fossil-rock-cliff-web", at: { x: 190, y: 600 }, width: 140 },
  2: { model: "lighthouse-web", at: { x: 470, y: 612 }, height: 118 },
  3: { model: "pond-laboratory-web", at: { x: 570, y: 445 }, width: 140 },
  4: { model: "first-aid-clinic-web", at: { x: 390, y: 276 }, width: 112 },
};

export type Prop = { model: string; at: StagePoint; width?: number; height?: number; rotationY?: number };

export const SCENERY: Prop[] = [
  { model: "big-forest-tree-web", at: { x: 130, y: 320 }, height: 65 },
  { model: "small-forest-tree-web", at: { x: 168, y: 288 }, height: 52 },
  { model: "small-forest-tree-web", at: { x: 240, y: 432 }, height: 48 },
  { model: "big-forest-tree-web", at: { x: 120, y: 486 }, height: 58 },
  { model: "small-forest-tree-web", at: { x: 300, y: 706 }, height: 50 },
  { model: "small-forest-tree-web", at: { x: 560, y: 676 }, height: 48 },
  { model: "big-forest-tree-web", at: { x: 640, y: 572 }, height: 63 },
  { model: "big-forest-tree-web", at: { x: 660, y: 236 }, height: 63 },
  { model: "small-forest-tree-web", at: { x: 692, y: 296 }, height: 48 },
  { model: "small-forest-tree-web", at: { x: 700, y: 402 }, height: 45 },
  { model: "green-bush-web", at: { x: 330, y: 430 }, width: 36 },
  { model: "green-bush-web", at: { x: 610, y: 340 }, width: 34 },
  { model: "green-bush-web", at: { x: 300, y: 628 }, width: 33 },
  { model: "garden-flowers-web", at: { x: 312, y: 318 }, width: 33 },
  { model: "garden-flowers-web", at: { x: 466, y: 318 }, width: 33 },
  { model: "garden-flowers-web", at: { x: 350, y: 336 }, width: 28 },
  { model: "wooden-fence-web", at: { x: 236, y: 378 }, width: 58 },
  { model: "wooden-fence-web", at: { x: 300, y: 384 }, width: 58 },
  { model: "wooden-signpost-web", at: { x: 428, y: 352 }, height: 53 },
];

// 흙길이 지나는 점 (시안의 길을 따라)
export const PATH_POINTS: StagePoint[] = [
  [376, 196], [390, 290], [448, 336], [520, 392], [556, 452], [530, 516], [484, 566], [410, 590], [320, 578], [244, 574], [196, 590],
].map(([x, y]) => ({ x, y }));

// 잠긴 과목 섬 (사회, 수학). 시안 칩 자리 옆에 둔다.
export const SMALL_ISLANDS: { at: StagePoint; rx: number; ry: number }[] = [
  { at: { x: 880, y: 262 }, rx: 70, ry: 34 },
  { at: { x: 930, y: 428 }, rx: 56, ry: 28 },
];

export const MODEL_BASE = "/models/environment";
