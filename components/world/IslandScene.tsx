"use client";

import { useMemo } from "react";
import {
  BufferGeometry,
  CatmullRomCurve3,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Shape,
  Vector3,
} from "three";
import type { TeacherLook } from "@/lib/types";
import { Model } from "@/components/world/Model";
import { WalkingTeacher } from "@/components/world/WalkingTeacher";
import {
  ISLAND_OUTLINE,
  LANDMARKS,
  MODEL_BASE,
  PATH_POINTS,
  SCENERY,
  SMALL_ISLANDS,
  toWorld,
  type StagePoint,
} from "@/components/world/islandLayout";

// 섬 옆면(주황) 두께. 시안은 화면에서 11px 정도라 월드로는 14.
const GROUND_DEPTH = 14;
// 윤곽을 시안의 섬 전체(옆면 포함)에서 땄으므로, 윗면을 그만큼 위로 올려 아래쪽이 잘리지 않게 한다.
const GROUND_LIFT_Z = -16;

function Ground() {
  const geometry = useMemo(() => {
    const curve = new CatmullRomCurve3(
      ISLAND_OUTLINE.map((p) => {
        const [x, , z] = toWorld(p);
        return new Vector3(x, 0, z);
      }),
      true,
      "centripetal",
    );
    const points = curve.getPoints(200);
    // 돌려 세우면 모양의 y가 -z가 된다.
    const shape = new Shape(points.map((p) => ({ x: p.x, y: -p.z }) as never));
    return new ExtrudeGeometry(shape, { depth: GROUND_DEPTH, bevelEnabled: false });
  }, []);
  return (
    <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} position={[0, -GROUND_DEPTH, GROUND_LIFT_Z]}>
      <meshBasicMaterial attach="material-0" color="#9ccf72" />
      <meshBasicMaterial attach="material-1" color="#e0aa72" />
    </mesh>
  );
}

function PathRibbon() {
  const geometry = useMemo(() => {
    const curve = new CatmullRomCurve3(
      PATH_POINTS.map((p) => {
        const [x, , z] = toWorld(p);
        return new Vector3(x, 0, z);
      }),
      false,
      "centripetal",
    );
    const samples = curve.getPoints(120);
    const half = 17;
    const positions: number[] = [];
    const index: number[] = [];
    samples.forEach((point, i) => {
      const next = samples[Math.min(i + 1, samples.length - 1)];
      const prev = samples[Math.max(i - 1, 0)];
      const tangent = next.clone().sub(prev).normalize();
      const nx = -tangent.z;
      const nz = tangent.x;
      positions.push(point.x + nx * half, 0.6, point.z + nz * half, point.x - nx * half, 0.6, point.z - nz * half);
      if (i < samples.length - 1) {
        const a = i * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    });
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(positions, 3));
    g.setIndex(index);
    return g;
  }, []);
  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial color="#f3dfb4" side={2} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

function SmallIsland({ at, rx, ry }: { at: StagePoint; rx: number; ry: number }) {
  const [x, , z] = toWorld(at);
  return (
    <mesh position={[x, -10, z]} scale={[rx, 1, ry / 0.6]}>
      <cylinderGeometry args={[1, 1, 20, 40]} />
      <meshBasicMaterial color="#9ccf72" />
    </mesh>
  );
}

export function IslandScene({
  teacherLook,
  teacherFeet,
}: {
  teacherLook: TeacherLook;
  teacherFeet: StagePoint;
}) {
  return (
    <>
      {SMALL_ISLANDS.map((island, i) => (
        <SmallIsland key={i} {...island} />
      ))}
      <Ground />
      <PathRibbon />

      {Object.entries(LANDMARKS).map(([order, landmark]) => (
        <Model
          key={order}
          url={`${MODEL_BASE}/${landmark.model}.glb`}
          at={landmark.at}
          size={{ width: landmark.width, height: landmark.height }}
          rotationY={landmark.rotationY}
        />
      ))}

      {SCENERY.map((prop, i) => (
        <Model
          key={i}
          url={`${MODEL_BASE}/${prop.model}.glb`}
          at={prop.at}
          size={{ width: prop.width, height: prop.height }}
          rotationY={prop.rotationY}
        />
      ))}

      <WalkingTeacher look={teacherLook} feet={teacherFeet} />
    </>
  );
}
