"use client";

import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import type { FlowerStage, TeacherLook } from "@/lib/types";
import { TEACHER_MODEL_URL } from "@/lib/teachers";
import { AnimatedModel } from "@/components/world/AnimatedModel";
import { GardenPlot } from "@/components/world/GardenPlot";
import { Model } from "@/components/world/Model";
import { STAGE_H, STAGE_W, toWorld } from "@/components/world/islandLayout";
import { useTilt } from "@/components/world/tilt";
import { TREE_STAGES } from "@/components/world/villageLayout";
import {
  HOME_BLOOM_SLOTS,
  HOME_BOARD_MODEL,
  HOME_CURRENT_FLOWER_AT,
  HOME_FOREST_COUNTS,
  HOME_FOREST_TREES,
  HOME_PLANTER,
  HOME_SCHOOL,
  HOME_SCHOOL_URL,
  HOME_TEACHER,
  HOME_BLOCKERS,
  HOME_WALK,
} from "@/components/world/villageHomeLayout";

const ENV = "/models/environment";

export type HomeGarden = {
  stage: FlowerStage;
  bloomedCount: number;
  watering: boolean;
};

// B0 홈 마을의 3D 장면: 뒤 숲의 나무, 숲속 학교, 화단, 선생님(나)와 학생.
// 하늘, 언덕, 마당, 길, 우체통, 등불, 게시판은 화면(HTML)에 있다.
export function HomeVillageScene({
  teacherLook,
  villageStage,
  garden,
  teacherAct,
  controls,
}: {
  teacherLook: TeacherLook;
  /** 뒤 숲 단계 0~3 */
  villageStage: 0 | 1 | 2 | 3;
  garden: HomeGarden | null;
  /** nonce가 바뀔 때마다 선생님이 그 동작을 한 번 한다(눌렀을 때, 물 줄 때) */
  teacherAct: { animation: string; nonce: number };
  /** 방향키로 선생님을 움직일 수 있는지 */
  controls: boolean;
}) {
  const forest = HOME_FOREST_TREES.slice(0, HOME_FOREST_COUNTS[villageStage]);
  return (
    <>
      {forest.map((spot, i) => (
        <Model
          key={i}
          url={TREE_STAGES[spot.tree].url}
          at={spot.at}
          size={{ height: spot.height }}
        />
      ))}

      <Model
        url={HOME_SCHOOL_URL}
        at={HOME_SCHOOL.at}
        size={{ height: HOME_SCHOOL.height }}
      />

      {/* 울타리와 가로등(HOME_FENCES, HOME_LAMPS)은 일단 그리지 않는다 */}
      <Model
        url={`${ENV}/wooden-notice-board-web.glb`}
        at={HOME_BOARD_MODEL.feet}
        size={{ width: HOME_BOARD_MODEL.width }}
      />

      {garden ? (
        <GardenPlot
          at={HOME_PLANTER.at}
          width={HOME_PLANTER.width}
          beds={HOME_PLANTER.beds}
          stage={garden.stage}
          bloomedCount={garden.bloomedCount}
          bloomSlots={HOME_BLOOM_SLOTS}
          currentAt={HOME_CURRENT_FLOWER_AT}
          watering={garden.watering}
        />
      ) : null}

      <WalkingTeacher look={teacherLook} act={teacherAct} controls={controls} />
    </>
  );
}

function blocked(x: number, y: number): boolean {
  return HOME_BLOCKERS.some(
    (b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h,
  );
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

// 방향키로 마을을 걷는 선생님(나). 걷는 동안은 걷는 동작, 서 있을 때는 가만히 서 있다가 가끔 손을 흔든다.
function WalkingTeacher({
  look,
  act,
  controls,
}: {
  look: TeacherLook;
  act: { animation: string; nonce: number };
  controls: boolean;
}) {
  const tilt = useTilt();
  const group = useRef<Group>(null);
  const turner = useRef<Group>(null);
  const yaw = useRef(0);
  const targetYaw = useRef(0);
  const pos = useRef({ ...HOME_TEACHER.feet });
  const held = useRef(new Set<string>());
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    if (!controls) {
      held.current.clear();
      return;
    }
    const down = (e: KeyboardEvent) => {
      if (!(e.key in ARROWS)) return;
      e.preventDefault(); // 방향키로 화면이 움직이지 않게 한다
      held.current.add(e.key);
    };
    const up = (e: KeyboardEvent) => held.current.delete(e.key);
    const clear = () => held.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, [controls]);

  useFrame((_, delta) => {
    let dx = 0;
    let dy = 0;
    for (const key of held.current) {
      dx += ARROWS[key][0];
      dy += ARROWS[key][1];
    }
    const isMoving = dx !== 0 || dy !== 0;
    if (isMoving) {
      const len = Math.hypot(dx, dy);
      const p = pos.current;
      // 가로, 세로를 따로 옮겨 본다. 막힌 쪽으로는 못 가지만 벽을 따라 미끄러질 수 있다.
      const nx = Math.min(
        HOME_WALK.maxX,
        Math.max(HOME_WALK.minX, p.x + (dx / len) * HOME_WALK.speed * delta),
      );
      if (!blocked(nx, p.y)) p.x = nx;
      const ny = Math.min(
        HOME_WALK.maxY,
        Math.max(
          HOME_WALK.minY,
          p.y + (dy / len) * HOME_WALK.speed * 0.7 * delta,
        ),
      );
      if (!blocked(p.x, ny)) p.y = ny;
      const start = toWorld(HOME_TEACHER.feet, 0, tilt);
      const now = toWorld(p, 0, tilt);
      group.current?.position.set(now[0] - start[0], 0, now[2] - start[2]);
      // 가는 쪽을 본다: 오른쪽 90도, 왼쪽 -90도, 위(뒤)로 180도, 아래(앞) 0도
      targetYaw.current =
        dx !== 0 ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : dy < 0 ? Math.PI : 0;
    } else {
      targetYaw.current = 0; // 멈추면 천천히 정면으로 돌아온다
    }
    // 가까운 쪽으로 부드럽게 돈다
    const diff =
      ((targetYaw.current - yaw.current + Math.PI * 3) % (Math.PI * 2)) -
      Math.PI;
    yaw.current += diff * Math.min(1, delta * 9);
    if (turner.current) turner.current.rotation.y = yaw.current;
    setMoving((m) => (m === isMoving ? m : isMoving));
  });

  return (
    <group ref={group}>
      <group ref={turner} position={toWorld(HOME_TEACHER.feet, 0, tilt)}>
        <AnimatedModel
          url={TEACHER_MODEL_URL[look]}
          at={{ x: STAGE_W / 2, y: STAGE_H / 2 }}
          height={HOME_TEACHER.height}
          animation={moving ? "walk" : "idle"}
          occasional={moving ? undefined : { animation: "wave", every: [3, 6] }}
          burst={act}
        />
      </group>
    </group>
  );
}
