"use client";

import { useMemo } from "react";
import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Vector3,
} from "three";
import type { Bloom, TeacherLook } from "@/lib/types";
import { studentModelUrl } from "@/content/students";
import { useStudentAnimal } from "@/stores/studentStore";
import { AnimatedModel } from "@/components/world/AnimatedModel";
import { Model } from "@/components/world/Model";
import { WalkingTeacher } from "@/components/world/WalkingTeacher";
import {
  MODEL_BASE,
  toWorld,
  type StagePoint,
} from "@/components/world/islandLayout";
import {
  FLOWER_BASE,
  FLOWER_STAGES,
  VILLAGE_LANDMARK,
  VILLAGE_PADS,
  VILLAGE_PATCHES,
  VILLAGE_PATH,
  VILLAGE_SCENERY,
} from "@/components/world/villageLayout";

export type VillageFlower = { at: StagePoint; bloom: Bloom };

const TEACHER_HEIGHT = 98; // 단원 지도 시안의 선생님 그림 높이

function Ribbon({
  points,
  half,
  y,
}: {
  points: StagePoint[];
  half: number;
  y: number;
}) {
  const geometry = useMemo(() => {
    const curve = new CatmullRomCurve3(
      points.map((p) => {
        const [x, , z] = toWorld(p);
        return new Vector3(x, 0, z);
      }),
      false,
      "centripetal",
    );
    const samples = curve.getPoints(160);
    const positions: number[] = [];
    const index: number[] = [];
    samples.forEach((point, i) => {
      const next = samples[Math.min(i + 1, samples.length - 1)];
      const prev = samples[Math.max(i - 1, 0)];
      const tangent = next.clone().sub(prev).normalize();
      const nx = -tangent.z;
      const nz = tangent.x;
      positions.push(
        point.x + nx * half,
        y,
        point.z + nz * half,
        point.x - nx * half,
        y,
        point.z - nz * half,
      );
      if (i < samples.length - 1) {
        const a = i * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    });
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(positions, 3));
    g.setIndex(index);
    return g;
  }, [points, half, y]);
  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial
        color="#f3dfb4"
        side={2}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  );
}

function FlatEllipse({
  at,
  rx,
  ry,
  color,
  y,
  opacity = 1,
}: {
  at: StagePoint;
  rx: number;
  ry: number;
  color: string;
  y: number;
  opacity?: number;
}) {
  const [x, , z] = toWorld(at);
  return (
    <mesh
      position={[x, y, z]}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[rx, ry / 0.62, 1]}
    >
      <circleGeometry args={[1, 48]} />
      <meshBasicMaterial
        color={color}
        transparent={opacity < 1}
        opacity={opacity}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-1}
      />
    </mesh>
  );
}

function Flower({ at, bloom }: VillageFlower) {
  return (
    <>
      <FlatEllipse at={at} rx={20} ry={11} color="#8f5a32" y={1.2} />
      {bloom === "none" ? null : (
        <Model
          url={`${FLOWER_BASE}/${FLOWER_STAGES[bloom].model}.glb`}
          at={at}
          size={{ height: FLOWER_STAGES[bloom].height }}
          shadow={false}
        />
      )}
    </>
  );
}

export function VillageScene({
  teacherLook,
  teacherFeet,
  flowers,
  studentAt,
}: {
  teacherLook: TeacherLook;
  teacherFeet: StagePoint;
  flowers: VillageFlower[];
  /** 내 학생이 야외 책상에서 기다리는 자리. 없으면 그리지 않는다 */
  studentAt: StagePoint | null;
}) {
  const animal = useStudentAnimal();
  return (
    <>
      {VILLAGE_PATCHES.map((patch, i) => (
        <FlatEllipse
          key={i}
          {...patch}
          color="#8cc263"
          y={0.3}
          opacity={0.55}
        />
      ))}
      <Ribbon points={VILLAGE_PATH} half={22} y={0.6} />
      {/* 길 시작을 둥글게 마무리 */}
      <FlatEllipse at={VILLAGE_PATH[0]} rx={22} ry={22 * 0.7} color="#f3dfb4" y={0.7} />
      {VILLAGE_PADS.map((pad, i) => (
        <FlatEllipse
          key={i}
          at={pad.at}
          rx={pad.r}
          ry={pad.r * 0.7}
          color="#f3dfb4"
          y={0.7}
        />
      ))}

      <Model
        url={`${MODEL_BASE}/${VILLAGE_LANDMARK.model}.glb`}
        at={VILLAGE_LANDMARK.at}
        size={{ width: VILLAGE_LANDMARK.width }}
      />
      {VILLAGE_SCENERY.map((prop, i) => (
        <Model
          key={i}
          url={`${MODEL_BASE}/${prop.model}.glb`}
          at={prop.at}
          size={{ width: prop.width, height: prop.height }}
          shadow={false}
        />
      ))}

      {flowers.map((flower, i) => (
        <Flower key={i} {...flower} />
      ))}

      {studentAt ? (
        <>
          <Model
            url="/models/student-chair.glb"
            at={{ x: studentAt.x, y: studentAt.y - 4 }}
            size={{ height: 52 }}
          />
          <AnimatedModel
            url={studentModelUrl(animal)}
            at={{ x: studentAt.x, y: studentAt.y - 2 }}
            height={80}
            animation="sit-raise"
            occasional={{ animation: "wave", every: [4, 8] }}
            lift={14}
          />
          <Model
            url="/models/desk.glb"
            at={{ x: studentAt.x, y: studentAt.y + 32 }}
            size={{ width: 58 }}
          />
        </>
      ) : null}

      <WalkingTeacher
        look={teacherLook}
        feet={teacherFeet}
        height={TEACHER_HEIGHT}
      />
    </>
  );
}
