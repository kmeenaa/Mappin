// 시간에 따라 바뀌는 하늘색과 조명색(홈, 숲). 화면은 이 값만 받아 칠한다.
export type Rgba = [number, number, number, number];
export type SkyLook = {
  skyTop: string;
  skyBottom: string;
  /** 3D 장면 빛 색 */
  light: string;
  /** 화면 전체에 깔리는 색 (밤의 푸른빛, 저녁의 주황빛) */
  tint: Rgba;
  /** 왼쪽 위에서 비추는 햇살 */
  glow: Rgba;
};

type Key = { at: number; top: string; bottom: string; light: string; tint: Rgba; glow: Rgba };

// 밤 11시부터 새벽 5시까지는 어두운 저녁, 나머지는 파란 하늘. 바뀔 때는 30분 동안 부드럽게 섞는다.
const NIGHT: Omit<Key, "at"> = { top: "#1b2a55", bottom: "#3b4d85", light: "#9fb0e8", tint: [20, 30, 90, 0.3], glow: [180, 190, 255, 0.04] };
const DAY: Omit<Key, "at"> = { top: "#6fb8e6", bottom: "#a9d9f3", light: "#fff0d6", tint: [255, 255, 255, 0], glow: [255, 214, 140, 0.34] };
const KEYS: Key[] = [
  { at: 0, ...NIGHT },
  { at: 5, ...NIGHT },
  { at: 5.5, ...DAY },
  { at: 22.5, ...DAY },
  { at: 23, ...NIGHT },
  { at: 24, ...NIGHT },
];

function parse(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parse(a);
  const [br, bg, bb] = parse(b);
  const c = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, "0");
  return `#${c(ar, br)}${c(ag, bg)}${c(ab, bb)}`;
}
function mixRgba(a: Rgba, b: Rgba, t: number): Rgba {
  return [0, 1, 2, 3].map((i) => a[i] + (b[i] - a[i]) * t) as Rgba;
}

/** hour: 0~24 (소수 가능, 예: 18.5 = 18시 30분) */
export function skyLook(hour: number): SkyLook {
  const h = ((hour % 24) + 24) % 24;
  let i = KEYS.length - 2;
  while (i > 0 && KEYS[i].at > h) i -= 1;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = (h - a.at) / (b.at - a.at);
  return {
    skyTop: mixHex(a.top, b.top, t),
    skyBottom: mixHex(a.bottom, b.bottom, t),
    light: mixHex(a.light, b.light, t),
    tint: mixRgba(a.tint, b.tint, t),
    glow: mixRgba(a.glow, b.glow, t),
  };
}

export function rgba([r, g, b, a]: Rgba): string {
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a.toFixed(3)})`;
}
