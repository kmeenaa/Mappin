"use client";

import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import type { FlowerStage, TeacherLook } from "@/lib/types";
import { TEACHER_MODEL_URL } from "@/lib/teachers";
import { useGLTF } from "@react-three/drei";
import { AnimatedModel, type HeldItem } from "@/components/world/AnimatedModel";
import { GardenPlot } from "@/components/world/GardenPlot";
import { Model } from "@/components/world/Model";
import { STAGE_H, STAGE_W, toWorld, type StagePoint } from "@/components/world/islandLayout";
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
  HOME_GARDEN_X,
  HOME_WALK,
} from "@/components/world/villageHomeLayout";

const ENV = "/models/environment";

// 물뿌리개는 손 자리(WateringCanGrip)에 맞춰 만든 모델이라 크기와 방향을 만지지 않고 그대로 붙인다.
const CAN_URL = "/models/watering-can-grip-web.glb";
const WATERING_CAN: HeldItem = { url: CAN_URL, bone: "WateringCanGrip", length: 0, native: true };
useGLTF.preload(CAN_URL);

export type HomeGarden = {
  stage: FlowerStage;
  bloomedCount: number;
  /** 물 주기가 시작되어 끝날 때까지(걸어가고, 붓고, 돌아오는 동안): 선생님 손에 물뿌리개가 있다 */
  watering: boolean;
  /** 물을 붓는 동안만 true: 물방울이 떨어진다 */
  pouring: boolean;
};

// 물 주기: 선생님이 화단 뒤로 걸어가 물을 붓고 서 있던 자리로 돌아온다.
export type WaterJob = {
  nonce: number;
  onPourStart: () => void;
  onPourEnd: () => void;
  onFinish: () => void;
};

const POUR_SECONDS = 2.9; // "water" 동작 길이(2.87초)
const WATER_SPEED = 1.35; // 방향키로 걸을 때보다 조금 빠르게
const STAND_AT: StagePoint = { x: HOME_CURRENT_FLOWER_AT.x - 8, y: 470 }; // 화단 바로 뒤, 키우는 꽃 곁
const SIDE_X = HOME_GARDEN_X + 214; // 화단 오른쪽 끝 밖: 화단 앞에서 올 때 돌아가는 길

// 지금 자리에서 화단 뒤까지 가는 길(중간 지점들). 화단을 뚫고 지나지 않게, 화단 앞에 있으면 오른쪽으로 돌아간다.
function routeTo(from: StagePoint): StagePoint[] {
  if (from.y > 484) return [{ x: SIDE_X, y: from.y }, { x: SIDE_X, y: STAND_AT.y }, STAND_AT];
  return [STAND_AT];
}
function routeBack(to: StagePoint): StagePoint[] {
  if (to.y > 484) return [{ x: SIDE_X, y: STAND_AT.y }, { x: SIDE_X, y: to.y }, to];
  return [to];
}

// B0 홈 마을의 3D 장면: 뒤 숲의 나무, 숲속 학교, 화단, 선생님(나)와 학생.
// 하늘, 언덕, 마당, 길, 우체통, 등불, 게시판은 화면(HTML)에 있다.
export function HomeVillageScene({
  teacherLook,
  villageStage,
  garden,
  teacherAct,
  controls,
  waterJob,
}: {
  teacherLook: TeacherLook;
  /** 뒤 숲 단계 0~3 */
  villageStage: 0 | 1 | 2 | 3;
  garden: HomeGarden | null;
  /** nonce가 바뀔 때마다 선생님이 그 동작을 한 번 한다(눌렀을 때, 물 줄 때) */
  teacherAct: { animation: string; nonce: number };
  /** 방향키로 선생님을 움직일 수 있는지 */
  controls: boolean;
  /** 물 주기 신호. nonce가 바뀔 때마다 한 번 한다 */
  waterJob: WaterJob | null;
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
          pouring={garden.pouring}
        />
      ) : null}

      <WalkingTeacher
        look={teacherLook}
        act={teacherAct}
        controls={controls}
        waterJob={waterJob}
        holdCan={garden?.watering ?? false}
      />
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
  waterJob,
  holdCan,
}: {
  look: TeacherLook;
  act: { animation: string; nonce: number };
  controls: boolean;
  waterJob: WaterJob | null;
  holdCan: boolean;
}) {
  const tilt = useTilt();
  const group = useRef<Group>(null);
  const turner = useRef<Group>(null);
  const yaw = useRef(0);
  const targetYaw = useRef(0);
  const pos = useRef({ ...HOME_TEACHER.feet });
  const held = useRef(new Set<string>());
  const [moving, setMoving] = useState(false);
  // 물 주기 진행: 가는 길, 붓는 중, 돌아오는 길
  const job = useRef<{ phase: "to" | "pour" | "back"; route: StagePoint[]; t: number; origin: StagePoint } | null>(null);
  const jobCallbacks = useRef(waterJob);
  const jobNonce = waterJob?.nonce ?? 0;

  useEffect(() => {
    jobCallbacks.current = waterJob;
  }, [waterJob]);

  useEffect(() => {
    if (jobNonce === 0) return;
    held.current.clear();
    const origin = { ...pos.current };
    job.current = { phase: "to", route: routeTo(origin), t: 0, origin };
  }, [jobNonce]);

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
    // 물 주기 중에는 방향키 대신 정해진 길을 간다
    const auto = job.current;
    let autoWalking = false;
    if (auto) {
      dx = 0;
      dy = 0;
      if (auto.phase === "pour") {
        if (auto.t === 0) jobCallbacks.current?.onPourStart();
        auto.t += delta;
        if (auto.t >= POUR_SECONDS) {
          jobCallbacks.current?.onPourEnd();
          auto.phase = "back";
          auto.route = routeBack(auto.origin);
        }
      } else {
        const p = pos.current;
        const target = auto.route[0];
        const gx = target.x - p.x;
        const gy = target.y - p.y;
        const dist = Math.hypot(gx, gy);
        const step = HOME_WALK.speed * WATER_SPEED * delta;
        if (dist <= step) {
          p.x = target.x;
          p.y = target.y;
          auto.route.shift();
          if (auto.route.length === 0) {
            if (auto.phase === "to") {
              auto.phase = "pour";
              auto.t = 0;
            } else {
              job.current = null;
              jobCallbacks.current?.onFinish();
            }
          }
        } else {
          p.x += (gx / dist) * step;
          p.y += (gy / dist) * step;
          // 가는 쪽을 본다(가로로 많이 가면 옆, 세로로 많이 가면 위/아래)
          if (Math.abs(gx) >= Math.abs(gy)) targetYaw.current = gx > 0 ? Math.PI / 2 : -Math.PI / 2;
          else targetYaw.current = gy < 0 ? Math.PI : 0;
          autoWalking = true;
        }
        const start = toWorld(HOME_TEACHER.feet, 0, tilt);
        const now = toWorld(p, 0, tilt);
        group.current?.position.set(now[0] - start[0], 0, now[2] - start[2]);
      }
    }
    const isMoving = autoWalking || dx !== 0 || dy !== 0;
    if (autoWalking) {
      // 위에서 방향을 정했다
    } else if (isMoving) {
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
      targetYaw.current = 0; // 멈추면 천천히 정면으로 돌아온다(물을 줄 때도 정면)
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
          hold={holdCan ? WATERING_CAN : undefined}
        />
      </group>
    </group>
  );
}
