// 3D 장면 좌표 계산(도화지 -> 월드). 화면은 1024x768 도화지 좌표(Figma)로 말하고,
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

export type Prop = { model: string; at: StagePoint; width?: number; height?: number; rotationY?: number };

export const MODEL_BASE = "/models/environment";
