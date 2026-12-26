import type { TreeStage } from "@/lib/types";
import type { StagePoint } from "@/components/world/islandLayout";

// 홈 마을(B0)의 자리와 크기. 도화지 1024x768 좌표(Figma "B0 홈")이고, 발이 닿는 아래 가운데 점으로 말한다.
// 카메라는 거의 정면에서 본다.
export const HOME_TILT = (8 * Math.PI) / 180;

export const HOME_SCHOOL = { at: { x: 394, y: 406 }, height: 310 };
export const HOME_SCHOOL_URL = "/models/school/schoolhouse.glb";

// 화단: 작은 화단(가로 120, 현재 크기의 1/4 면적) 3개를 이어 붙인 긴 화단. 전체 가로 360. height는 눌러지는 자리의 높이
// 화단은 학교와 가운데가 맞도록 학교와 같은 가로 자리에 놓는다.
export const HOME_GARDEN_X = HOME_SCHOOL.at.x - 4; // 모델의 눈에 보이는 가운데를 맞추려고 4만큼 더 옮김
export const HOME_PLANTER = { at: { x: HOME_GARDEN_X, y: 506 }, width: 360, beds: 3, height: 70 };
// 핀 꽃 8송이는 화단마다 3송이씩(마지막 화단은 2송이와 지금 키우는 꽃 자리)
const BED_CENTERS = [HOME_GARDEN_X - 120, HOME_GARDEN_X, HOME_GARDEN_X + 120];
export const HOME_BLOOM_SLOTS: StagePoint[] = Array.from({ length: 8 }, (_, i) => ({
  x: BED_CENTERS[Math.floor(i / 3)] + ((i % 3) - 1) * 32,
  y: i % 2 === 0 ? 506 : 512,
}));
export const HOME_CURRENT_FLOWER_AT: StagePoint = { x: HOME_GARDEN_X + 152, y: 509 };

// 선생님(나): 학교 앞에 서 있다. 학생은 홈에 두지 않는다(숲에서 만난다)
export const HOME_TEACHER = { feet: { x: 700, y: 446 }, height: 170 };

// 선생님이 방향키로 걸을 수 있는 땅(발이 닿는 점의 범위)과 걷는 빠르기(초당 px)
export const HOME_WALK = { minX: 50, maxX: 974, minY: 392, maxY: 748, speed: 95 };

// 선생님이 지나갈 수 없는 자리: 발이 닿는 점이 들어갈 수 없는 상자(도화지 좌표). 모델의 발자국에 여유를 조금 더한 크기
export const HOME_BLOCKERS: { x: number; y: number; w: number; h: number }[] = [
  { x: 282, y: 372, w: 236, h: 62 }, // 학교
  { x: HOME_GARDEN_X - 184, y: 484, w: 368, h: 34 }, // 화단
  { x: 816, y: 398, w: 112, h: 26 }, // 게시판
];

// 뒤 숲의 나무 자리. 뒤 숲 단계(0~3)가 오를수록 앞에서부터 이만큼 보인다.
export const HOME_FOREST_COUNTS = [0, 3, 6, 10] as const;
export const HOME_FOREST_TREES: { tree: Extract<TreeStage, "grown" | "fruit">; at: StagePoint; height: number }[] = [
  { tree: "fruit", at: { x: 65, y: 360 }, height: 110 },
  { tree: "grown", at: { x: 150, y: 350 }, height: 120 },
  { tree: "fruit", at: { x: 220, y: 355 }, height: 100 },
  { tree: "fruit", at: { x: 660, y: 360 }, height: 120 },
  { tree: "grown", at: { x: 710, y: 360 }, height: 100 },
  { tree: "grown", at: { x: 575, y: 360 }, height: 110 },
  { tree: "grown", at: { x: 40, y: 380 }, height: 100 },
  { tree: "fruit", at: { x: 745, y: 370 }, height: 90 },
  { tree: "fruit", at: { x: 175, y: 370 }, height: 90 },
  { tree: "fruit", at: { x: 605, y: 370 }, height: 90 },
];


// 게시판: 모델은 3D, 누르는 자리와 핀한 편지는 화면(HTML)에 있다
export const HOME_BOARD_MODEL = { feet: { x: 872, y: 414 }, width: 112 };
export const HOME_BOARD = { x: 816, y: 296, w: 112, h: 118 };

// 길의 가로등: 단원 하나를 다 키울 때마다 하나씩 불빛이 켜진다. glow는 등이 매달린 자리(발에서 왼쪽 위)
export const HOME_LAMPS = [
  { feet: { x: 520, y: 634 }, height: 100 },
  { feet: { x: 620, y: 674 }, height: 100 },
];
export const HOME_LAMP_GLOW = { dx: -15, dy: -65, size: 64 };

// 화단 양옆의 낮은 울타리
export const HOME_FENCES = [
  { feet: { x: 206, y: 512 }, width: 84 },
  { feet: { x: 654, y: 512 }, width: 84 },
];
export const HOME_FOREST_SIGN = { x: 580, y: 690 };
