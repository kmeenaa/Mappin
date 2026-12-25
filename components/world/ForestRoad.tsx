"use client";

import { useMemo } from "react";
import { BufferGeometry, DoubleSide, Float32BufferAttribute } from "three";
import { useTilt } from "@/components/world/tilt";
import { toWorld, type StagePoint } from "@/components/world/islandLayout";

const FILL = "#e3c18a";

// 점들을 따라 땅에 깔리는 납작한 띠. 화면 좌표로 양옆을 벌린 뒤 월드로 옮겨서, 흙과 나무와 같은 카메라 각도로 놓인다.
function ribbon(points: StagePoint[], width: number, tilt: number, y: number): BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  points.forEach((p, i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * (width / 2);
    const ny = (dx / len) * (width / 2);
    const l = toWorld({ x: p.x + nx, y: p.y + ny }, y, tilt);
    const r = toWorld({ x: p.x - nx, y: p.y - ny }, y, tilt);
    positions.push(...l, ...r);
    if (i > 0) {
      const k = i * 2;
      index.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  return geometry;
}

/** 카드 사이 빈 곳을 잇는 흙길. segments는 도화지 좌표의 점 목록들 */
export function ForestRoad({ segments, width }: { segments: StagePoint[][]; width: number }) {
  const tilt = useTilt();
  const layers = useMemo(
    () =>
      segments.map((seg) => ribbon(seg, width, tilt, 0.6)),
    [segments, width, tilt],
  );
  return (
    <>
      {layers.map((geometry, i) => (
        <mesh key={i} geometry={geometry}>
          <meshBasicMaterial color={FILL} side={DoubleSide} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}
