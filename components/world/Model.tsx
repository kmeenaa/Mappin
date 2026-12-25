"use client";

import { useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { Box3, CanvasTexture, Vector3, type Mesh, type MeshStandardMaterial, type Object3D } from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { padModelTextures } from "@/components/world/texturePad";
import { ModelBoundary } from "@/components/world/ModelBoundary";
import { useTilt } from "@/components/world/tilt";
import { screenHeight, TILT, toWorld, type StagePoint } from "@/components/world/islandLayout";

export type FitSize = { width?: number; height?: number }; // 화면에서 보이는 크기(px)

// 모델을 바닥 가운데가 원점이 되게 옮기고, 원하는 크기로 맞춘다.
// 모델의 JPEG 노멀맵은 압축 얼룩이 빛을 받아 거칠게 긁힌 듯 보이므로 쓰지 않고, 색 텍스처는 비스듬히 봐도 선명하게 한다.
function smoothMaterials(object: Object3D) {
  padModelTextures(object);
  object.traverse((child) => {
    const materials = (child as Mesh).material;
    if (!materials) return;
    for (const material of Array.isArray(materials) ? materials : [materials]) {
      const m = material as MeshStandardMaterial;
      if (m.normalMap) {
        m.normalMap = null;
        m.needsUpdate = true;
      }
      if (m.map) m.map.anisotropy = 16;
    }
  });
}

export function fitModel(scene: Object3D, size: FitSize, tilt = TILT, rotationX = 0) {
  const object = cloneSkinned(scene);
  smoothMaterials(object);
  object.rotation.x = rotationX; // 눕히거나 기울인 모양 그대로 크기와 바닥을 잰다
  const box = new Box3().setFromObject(object);
  const dims = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  const scale = size.height ? screenHeight(size.height, tilt) / dims.y : (size.width ?? 100) / dims.x;
  const footprint = Math.max(dims.x, dims.z) * scale;
  return { object, scale, footprint, offset: [-center.x, -box.min.y, -center.z] as [number, number, number] };
}

// 가장자리가 부드럽게 흐려지는 둥근 그림자 무늬(한 번만 만든다)
let softShadow: CanvasTexture | null = null;
function softShadowTexture(): CanvasTexture {
  if (softShadow) return softShadow;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(40,70,30,0.55)");
  g.addColorStop(0.55, "rgba(40,70,30,0.32)");
  g.addColorStop(1, "rgba(40,70,30,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  softShadow = new CanvasTexture(canvas);
  return softShadow;
}

// 발밑에 깔리는 부드러운 그림자. 빛이 왼쪽 위에서 온다고 보고 오른쪽 앞으로 살짝 밀려 있다.
// 빛 계산이 아니라 그림이라 어디서든 같게 보인다.
export function GroundShadow({ radius }: { radius: number }) {
  const map = useMemo(() => softShadowTexture(), []);
  const r = radius * 1.25;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[r * 0.14, 1.5, r * 0.1]} renderOrder={1}>
      <planeGeometry args={[r * 2, r * 2]} />
      <meshBasicMaterial map={map} transparent opacity={0.85} depthWrite={false} toneMapped={false} />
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
