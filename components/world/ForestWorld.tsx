"use client";

import type { ReactNode } from "react";
import type { TeacherLook, TreeStage } from "@/lib/types";
import { TEACHER_MODEL_URL } from "@/lib/teachers";
import { studentModelUrl } from "@/content/students";
import { useStudentAnimal } from "@/stores/studentStore";
import { AnimatedModel } from "@/components/world/AnimatedModel";
import { ForestRoad } from "@/components/world/ForestRoad";
import { Model } from "@/components/world/Model";
import { WorldCanvas, type WorldStatus } from "@/components/world/WorldCanvas";
import { SIN, toWorld, type StagePoint } from "@/components/world/islandLayout";
import { FOREST_TREE_PX_PER_UNIT, TREE_STAGES } from "@/components/world/villageLayout";
import { HOME_TILT } from "@/components/world/villageHomeLayout";

export type ForestTree = { at: StagePoint; tree: TreeStage };
export type ForestStand = { student: StagePoint; teacher: StagePoint };

const FOREST_W = 1024;
const ROAD_WIDTH = 33;
const TEACHER_HEIGHT = 144; // 선생님(나)과 학생이 비슷한 크기로 보이게 맞춘다
// 학생은 책상과 의자에 앉아 수업을 기다린다. 수치는 교실(StudentWorld)과 같은 비율이고 크기만 줄였다.
const SEAT_SCALE = 0.46;
const DEPTH = Math.sin(HOME_TILT) / SIN;
const DESK_TOP = (146 * 1.68) / 1.9;

type ForestWorldProps = {
  /** 3D 장면 빛 색(시각에 따라 바뀐다) */
  lightColor?: string;
  teacherLook: TeacherLook;
  /** 숲 전체 높이(px). 3D 그림판이 이 높이로 길게 깔린다 */
  height: number;
  trees: ForestTree[];
  /** 카드 사이를 잇는 흙길의 점들 */
  road: StagePoint[][];
  stand: ForestStand | null;
  /** 차시를 누를 때마다 올라가는 수. 올라가면 선생님은 기뻐하고 학생은 고개를 끄덕인다 */
  pickNonce: number;
  /** scenery: 길과 나무. characters: 선생님(나)과 학생. 이름표와 말풍선 위에 보이도록 두 겹으로 따로 그린다 */
  layer: "scenery" | "characters";
  onStatus: (status: WorldStatus) => void;
  /** 3D를 쓸 수 없을 때만 보여줄 그림 */
  fallback: ReactNode;
};

// B1 숲의 3D 장면. 단계별 나무와 선생님(나), 내 학생만 그린다.
// 길, 원, 번호, 이름표, 단원 띠, 버튼은 화면(HTML)에 있다.
export function ForestWorld({ teacherLook, height, trees, road, stand, pickNonce, layer, lightColor, onStatus, fallback }: ForestWorldProps) {
  const animal = useStudentAnimal();
  return (
    <WorldCanvas
      onStatus={onStatus}
      fallback={fallback}
      tilt={HOME_TILT}
      lightColor={lightColor}
      size={{ width: FOREST_W, height }}
      target={toWorld({ x: FOREST_W / 2, y: height / 2 }, 0, HOME_TILT)}
    >
      {layer === "scenery" ? (
        <>
          <ForestRoad segments={road} width={ROAD_WIDTH} />
          {trees.map((t, i) => (
            <Model
              key={i}
              url={TREE_STAGES[t.tree].url}
              at={t.at}
              size={{ width: TREE_STAGES[t.tree].units * FOREST_TREE_PX_PER_UNIT }}
            />
          ))}
        </>
      ) : null}
      {layer === "characters" && stand ? (
        <>
          <AnimatedModel url={TEACHER_MODEL_URL[teacherLook]} at={{ x: stand.teacher.x, y: stand.student.y + 52 * SEAT_SCALE * DEPTH }} height={TEACHER_HEIGHT} animation="idle" occasional={{ animation: "wave", every: [4, 8] }} burst={{ animation: "success", nonce: pickNonce }} />
          <Model url="/models/student-chair.glb" at={{ x: stand.student.x, y: stand.student.y - 11 * SEAT_SCALE * DEPTH }} size={{ height: 156 * SEAT_SCALE }} />
          <AnimatedModel
            url={studentModelUrl(animal)}
            at={{ x: stand.student.x, y: stand.student.y - 4 * SEAT_SCALE * DEPTH }}
            height={267 * SEAT_SCALE}
            animation="sit-idle"
            occasional={{ animation: "sit-scratch", every: [6, 11] }}
            burst={{ animation: "sit-nod", nonce: pickNonce }}
            lift={74 * SEAT_SCALE}
          />
          <Model url="/models/desk.glb" at={{ x: stand.student.x, y: stand.student.y + 52 * SEAT_SCALE * DEPTH }} size={{ width: 146 * SEAT_SCALE }} />
          <Model
            url="/models/school/open-book-web.glb"
            at={{ x: stand.student.x - 3, y: stand.student.y + 52 * SEAT_SCALE * DEPTH }}
            size={{ width: 78 * SEAT_SCALE }}
            lift={DESK_TOP * SEAT_SCALE * Math.cos(HOME_TILT)}
          />
        </>
      ) : null}
    </WorldCanvas>
  );
}
