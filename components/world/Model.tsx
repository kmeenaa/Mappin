"use client";

import { useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { Box3, Vector3, type Object3D } from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { ModelBoundary } from "@/components/world/ModelBoundary";
import { useTilt } from "@/components/world/tilt";
import { screenHeight, TILT, toWorld, type StagePoint } from "@/components/world/islandLayout";

export type FitSize = { width?: number; height?: number }; // 화면에서 보이는 크기(px)

// 모델을 바닥 가운데가 원점이 되게 옮기고, 원하는 크기로 맞춘다.
export function fitModel(scene: Object3D, size: FitSize, tilt = TILT, rotationX = 0) {
  const object = cloneSkinned(scene);
  object.rotation.x = rotationX; // 눕히거나 기울인 모양 그대로 크기와 바닥을 잰다
  const box = new Box3().setFromObject(object);
  const dims = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  const scale = size.height ? screenHeight(size.height, tilt) / dims.y : (size.width ?? 100) / dims.x;
  const footprint = Math.max(dims.x, dims.z) * scale;
  return { object, scale, footprint, offset: [-center.x, -box.min.y, -center.z] as [number, number, number] };
}

// 발밑에 깔리는 둥글고 옅은 그림자. 빛 계산이 아니라 그림이라 어디서든 같게 보인다.
export function GroundShadow({ radius }: { radius: number }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 1.5, 0]} renderOrder={1}>
      <circleGeometry args={[radius, 32]} />
      <meshBasicMaterial color="#35582a" transparent opacity={0.22} depthWrite={false} />
    </mesh>
  );
}

function Loaded({ url, at, size, rotationX, rotationY, shadow, lift }: { url: string; at: StagePoint; size: FitSize; rotationX: number; rotationY: number; shadow: boolean; lift: number }) {
  const gltf = useGLTF(url);
  const tilt = useTilt();
  const fitted = useMemo(() => fitModel(gltf.scene, size, tilt, rotationX), [gltf, size, tilt, rotationX]);
  return (
    <group position={toWorld(at, 0, tilt)}>
      {shadow ? <GroundShadow radius={fitted.footprint * 0.5} /> : null}
      <group position={[0, screenHeight(lift, tilt), 0]} rotation={[0, rotationY, 0]}>
        <group scale={fitted.scale}>
          <primitive object={fitted.object} position={fitted.offset} />
        </group>
      </group>
    </group>
  );
}

// 모델이 안 불러와지면 같은 자리에 기본 상자를 둔다.
function Placeholder({ at, size, lift }: { at: StagePoint; size: FitSize; lift: number }) {
  const tilt = useTilt();
  const w = size.width ?? (size.height ?? 80) * 0.6;
  const h = size.height ? screenHeight(size.height, tilt) : w * 0.8;
  const [x, , z] = toWorld(at, 0, tilt);
  return (
    <mesh position={[x, h / 2 + screenHeight(lift, tilt), z]}>
      <boxGeometry args={[w, h, w * 0.8]} />
      <meshStandardMaterial color="#9ccf72" />
    </mesh>
  );
}

/** rotationX: 앞으로 눕히는 각도(라디안, 음수가 앞으로 눕는 쪽). lift: 바닥에서 화면 기준 px만큼 띄운다 (책상을 학생 무릎 높이에 두는 것처럼). 그림자는 바닥에 남는다 */
export function Model({ url, at, size, rotationX = 0, rotationY = 0, shadow = true, lift = 0 }: { url: string; at: StagePoint; size: FitSize; rotationX?: number; rotationY?: number; shadow?: boolean; lift?: number }) {
  return (
    <ModelBoundary fallback={<Placeholder at={at} size={size} lift={lift} />}>
      <Loaded url={url} at={at} size={size} rotationX={rotationX} rotationY={rotationY} shadow={shadow} lift={lift} />
    </ModelBoundary>
  );
}
