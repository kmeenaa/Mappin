"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import type { Group } from "three";
import { fitModel } from "@/components/world/Model";
import { ModelBoundary } from "@/components/world/ModelBoundary";
import { screenHeight, STAGE_W, toWorld } from "@/components/world/islandLayout";
import { useTilt } from "@/components/world/tilt";

const ENV = "/models/environment";
const URLS = {
  a: `${ENV}/fluffy-cloud-type-a-white-web.glb`,
  b: `${ENV}/fluffy-cloud-type-b-white-web.glb`,
  c: `${ENV}/fluffy-cloud-type-c-white-web.glb`,
} as const;

// top: 구름 가운데가 보일 화면 높이(px), duration: 한 바퀴(왼쪽 밖 -> 오른쪽 밖) 걸리는 초, phase: 처음 위치(0~1)
const CLOUDS: { kind: keyof typeof URLS; top: number; width: number; duration: number; phase: number }[] = [
  { kind: "a", top: 62, width: 170, duration: 110, phase: 0.12 },
  { kind: "b", top: 118, width: 130, duration: 80, phase: 0.45 },
  { kind: "c", top: 168, width: 200, duration: 140, phase: 0.7 },
  { kind: "a", top: 92, width: 110, duration: 70, phase: 0.88 },
];
const FEET_Y = 250; // 구름이 놓이는 땅 위치(숲과 학교 뒤). 높이는 lift로 올려 하늘에 둔다
// 도화지(1024) 양옆으로 이만큼 더 넓게 그려서, 화면이 가로로 더 넓어도 좌우 여백 없이 하늘 끝까지 구름이 떠 간다
export const SKY_SIDE = 700;
// 위로도 이만큼 더 넓게 그려서, 화면이 세로로 길어도 구름 윗부분이 도화지 위에서 잘리지 않는다
export const SKY_TOP = 500;
const MARGIN = SKY_SIDE + 240; // 그 바깥에서 시작하고 끝나는 여유

function Cloud({ kind, top, width, duration, phase }: (typeof CLOUDS)[number]) {
  const gltf = useGLTF(URLS[kind]);
  const tilt = useTilt();
  const fitted = useMemo(() => fitModel(gltf.scene, { width }, tilt), [gltf, width, tilt]);
  const group = useRef<Group>(null);
  const reduced = useMemo(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const lift = FEET_Y - (top + width * 0.25);
  const span = STAGE_W + MARGIN * 2;

  useFrame(({ clock }) => {
    if (!group.current) return;
    // 움직임을 줄이는 설정이면 처음 위치에 멈춰 둔다
    const t = reduced ? 0 : clock.getElapsedTime();
    const x = -MARGIN + ((phase + t / duration) % 1) * span;
    const [wx, , wz] = toWorld({ x, y: FEET_Y }, 0, tilt);
    group.current.position.set(wx, screenHeight(lift, tilt), wz);
  });

  return (
    <group ref={group}>
      <group scale={fitted.scale}>
        <primitive object={fitted.object} position={fitted.offset} />
      </group>
    </group>
  );
}

// 홈 하늘에 천천히 떠 다니는 3D 구름. 장식이라 눌리지 않는다. 모델이 안 불러와지면 구름만 안 보인다.
export function SkyClouds3D() {
  return (
    <>
      {CLOUDS.map((cloud, i) => (
        <ModelBoundary key={i} fallback={null}>
          <Cloud {...cloud} />
        </ModelBoundary>
      ))}
    </>
  );
}
