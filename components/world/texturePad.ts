import { CanvasTexture, SRGBColorSpace, type BufferGeometry, type Mesh, type MeshStandardMaterial, type Texture } from "three";

// 캐릭터 색 텍스처는 면 조각 사이가 검은색이라, 멀리서 줄여 그리면 검은 선이 번져 긁히고 찢어진 듯 보인다.
// 조각이 차지하는 칸(UV)을 알아내 그 바깥 칸을 가장자리 색으로 채워(패딩) 새 텍스처로 바꾼다.

const PAD_PIXELS = 24;
const done = new WeakSet<MeshStandardMaterial>();
const padded = new WeakMap<Texture, Texture>();

function paintCoverage(ctx: CanvasRenderingContext2D, geometry: BufferGeometry, size: number, flipped: boolean) {
  const uv = geometry.getAttribute("uv");
  if (!uv) return;
  const index = geometry.getIndex();
  const count = index ? index.count : uv.count;
  const path = new Path2D(); // 삼각형을 한 번에 모아 그린다
  for (let i = 0; i < count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = index ? index.getX(i + k) : i + k;
      const x = uv.getX(v) * size;
      const y = (flipped ? 1 - uv.getY(v) : uv.getY(v)) * size;
      if (k === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    path.closePath();
  }
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  ctx.fill(path);
  ctx.stroke(path);
}

function padTexture(source: Texture, meshes: Mesh[]): Texture | null {
  const image = source.image as CanvasImageSource & { width: number; height: number };
  if (!image || !image.width) return null;
  const w = image.width;
  const h = image.height;
  const color = document.createElement("canvas");
  color.width = w;
  color.height = h;
  const cctx = color.getContext("2d", { willReadFrequently: true });
  const mask = document.createElement("canvas");
  mask.width = w;
  mask.height = h;
  const mctx = mask.getContext("2d", { willReadFrequently: true });
  if (!cctx || !mctx) return null;
  cctx.drawImage(image, 0, 0);
  const pixels = cctx.getImageData(0, 0, w, h);
  const data = pixels.data;
  // 이미지가 위아래로 뒤집혀 올라올 수도 있어, 칸 안에 검은 점이 더 적게 들어오는 쪽을 맞는 방향으로 고른다.
  const covered = new Uint8Array(w * h);
  let best = Infinity;
  for (const flipped of [false, true]) {
    mctx.clearRect(0, 0, w, h);
    for (const mesh of meshes) paintCoverage(mctx, mesh.geometry, w, flipped);
    const m = mctx.getImageData(0, 0, w, h).data;
    let dark = 0;
    for (let i = 0; i < covered.length; i++) {
      if (m[i * 4 + 3] > 127 && data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2] < 40) dark++;
    }
    if (dark < best) {
      best = dark;
      for (let i = 0; i < covered.length; i++) covered[i] = m[i * 4 + 3] > 127 ? 1 : 0;
    }
  }

  // 칸 바깥을 안쪽 가장자리 색으로 한 겹씩 바깥으로 번지게 채운다. 경계에 닿은 점만 따라가므로 빠르다.
  const total = w * h;
  const queued = new Uint8Array(total);
  let frontier = new Int32Array(total);
  let next = new Int32Array(total);
  let frontierSize = 0;
  const fillFrom = (p: number): number => {
    const x = p % w;
    if (x > 0 && covered[p - 1]) return p - 1;
    if (x < w - 1 && covered[p + 1]) return p + 1;
    if (p >= w && covered[p - w]) return p - w;
    if (p < total - w && covered[p + w]) return p + w;
    return -1;
  };
  for (let p = 0; p < total; p++) {
    if (!covered[p] && fillFrom(p) >= 0) {
      frontier[frontierSize++] = p;
      queued[p] = 1;
    }
  }
  const filled = new Int32Array(total);
  for (let pass = 0; pass < PAD_PIXELS && frontierSize > 0; pass++) {
    let filledSize = 0;
    for (let i = 0; i < frontierSize; i++) {
      const p = frontier[i];
      const from = fillFrom(p);
      if (from < 0) continue;
      data[p * 4] = data[from * 4];
      data[p * 4 + 1] = data[from * 4 + 1];
      data[p * 4 + 2] = data[from * 4 + 2];
      filled[filledSize++] = p;
    }
    let nextSize = 0;
    for (let i = 0; i < filledSize; i++) {
      const p = filled[i];
      covered[p] = 1;
    }
    for (let i = 0; i < filledSize; i++) {
      const p = filled[i];
      const x = p % w;
      const around = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p >= w ? p - w : -1, p < total - w ? p + w : -1];
      for (const q of around) {
        if (q >= 0 && !covered[q] && !queued[q]) {
          queued[q] = 1;
          next[nextSize++] = q;
        }
      }
    }
    [frontier, next] = [next, frontier];
    frontierSize = nextSize;
  }
  cctx.putImageData(pixels, 0, 0);

  const texture = new CanvasTexture(color);
  texture.flipY = source.flipY;
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = source.wrapS;
  texture.wrapT = source.wrapT;
  texture.anisotropy = 16;
  return texture;
}

// 같은 이미지를 여러 머티리얼이 나눠 쓰는 모델이 있어(캐릭터: 몸 조각마다 머티리얼이 다르고 이미지는 하나),
// 이미지별로 그 이미지를 쓰는 모든 조각의 칸을 합쳐서 한 번만 패딩한다.
type Group = { texture: Texture; meshes: Set<Mesh>; materials: Set<MeshStandardMaterial> };

export function padModelTextures(root: { traverse: (fn: (o: unknown) => void) => void }) {
  const groups = new Map<unknown, Group>();
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const std = material as MeshStandardMaterial;
      if (!std.map || done.has(std)) continue;
      const key = std.map.image;
      const group = groups.get(key) ?? { texture: std.map, meshes: new Set<Mesh>(), materials: new Set<MeshStandardMaterial>() };
      group.meshes.add(mesh);
      group.materials.add(std);
      groups.set(key, group);
    }
  });
  groups.forEach((group) => {
    group.materials.forEach((m) => done.add(m));
    let next = padded.get(group.texture);
    if (!next) {
      next = padTexture(group.texture, [...group.meshes]) ?? undefined;
      if (next) padded.set(group.texture, next);
    }
    if (!next) return;
    group.materials.forEach((m) => {
      m.map = next;
      m.needsUpdate = true;
    });
  });
}
