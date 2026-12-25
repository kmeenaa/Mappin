"use client";

import type { ReactNode } from "react";
import { studentModelUrl } from "@/content/students";
import { useStudentAnimal } from "@/stores/studentStore";
import { AnimatedModel } from "@/components/world/AnimatedModel";
import { Model } from "@/components/world/Model";
import { WorldCanvas, type WorldStatus } from "@/components/world/WorldCanvas";
import { SIN, type StagePoint } from "@/components/world/islandLayout";

// 설명하기, 질문받기에서 학생이 앉는 자리. 책상 다리 끝이 칠판 틀의 아래쪽(564)과 나란하다.
export const STUDENT_SEAT: StagePoint = { x: 832, y: 549 };

export type StudentAction = "sit-listen" | "sit-raise" | "sit-write" | "sit-idle";

type StudentWorldProps = {
  /** 의자 앞발이 닿는 자리 (도화지 좌표) */
  feet: StagePoint;
  action: StudentAction;
  /** true인 동안 손을 든다. 앉은 자세 위에 천천히 들고, 끝나면 천천히 내린다 */
  raiseHand?: boolean;
  /** 값이 바뀔 때마다 동작을 한 번 보여 준다(예: 고개 끄덕임) */
  burst?: { animation: string; nonce: number };
  /** 가만히 앉아 있을 때 가끔 머리를 긁는 등 작은 몸짓을 한다 */
  fidget?: boolean;
  /** 전체 크기 배율. 학생 패널처럼 작은 자리에 놓을 때 줄인다 (기본 1) */
  scale?: number;
  onStatus?: (status: WorldStatus) => void;
  /** 3D를 쓸 수 없을 때만 보여줄 그림 */
  fallback?: ReactNode;
};

// 학생은 거의 정면(눈높이)에서 본다. 섬 지도보다 카메라가 낮다.
const STUDENT_TILT = (5 * Math.PI) / 180;
// 앞뒤 간격(도화지 px)은 카메라 각도가 낮아지면 같은 실제 거리가 더 적게 보인다. 25도 기준으로 잡은 값을 맞춘다.
const DEPTH = Math.sin(STUDENT_TILT) / SIN;

// 책상 위 물건. 책상 모델은 가로 1.9, 높이 1.68이라 윗면 높이는 책상 가로(146)의 1.68/1.9배이다.
const DESK_TOP = (146 * 1.68) / 1.9;
// 펼친 노트는 책상 위에 평평하게 눕혀 둔다.
const NOTE_LEAN = 0;

// 설명하기 같은 분할 화면의 3D 학생. 의자에 앉아 있고, 가끔 고개를 끄덕인다.
// 반응은 이해했는지를 뜻하지 않는다 (docs/screens.md C3).
export function StudentWorld({ feet, action, raiseHand = false, burst, fidget = false, scale = 1, onStatus, fallback = null }: StudentWorldProps) {
  const animal = useStudentAnimal();
  return (
    <WorldCanvas onStatus={onStatus ?? (() => {})} fallback={fallback} tilt={STUDENT_TILT}>
      <Model url="/models/student-chair.glb" at={{ x: feet.x, y: feet.y - 11 * scale * DEPTH }} size={{ height: 156 * scale }} />
      <AnimatedModel
        url={studentModelUrl(animal)}
        at={{ x: feet.x, y: feet.y - 4 * scale * DEPTH }}
        height={267 * scale}
        animation={action}
        occasional={action === "sit-listen" ? { animation: "sit-nod", every: [3, 6] } : action === "sit-idle" && fidget ? { animation: "sit-scratch", every: [6, 11] } : undefined}
        burst={burst}
        overlay={{ animation: "sit-raise", active: raiseHand, holdAt: 1.0, rise: 0.9, fall: 1.1, minHold: 2.0 }}
        lift={74 * scale}
      />
      {/* 책상은 학생 앞(카메라 쪽) 바닥에 놓는다. 크기로 윗면이 무릎 높이에 오게 한다. 곰은 정면(카메라)을 본다 */}
      <Model url="/models/desk.glb" at={{ x: feet.x, y: feet.y + 52 * scale * DEPTH }} size={{ width: 146 * scale }} shadow={false} />
      {/* 책상 위: 펼친 노트 */}
      <Model
        url="/models/school/open-book-web.glb"
        at={{ x: feet.x - 6 * scale, y: feet.y + 52 * scale * DEPTH }}
        size={{ width: 78 * scale }}
        rotationX={NOTE_LEAN}
        shadow={false}
        lift={DESK_TOP * scale * Math.cos(STUDENT_TILT)}
      />
      {/* 연필은 쓰는 동작(sit-write)을 할 때만 손에 쥔다 */}
      {action === "sit-write" ? (
        <Model
          url="/models/school/pencil-web.glb"
          at={{ x: feet.x + 14 * scale, y: feet.y + 52 * scale * DEPTH }}
          size={{ width: 8 * scale }}
          rotationX={-Math.PI / 2}
          rotationY={Math.PI / 2 + 0.5}
          shadow={false}
          lift={(DESK_TOP + 4) * scale * Math.cos(STUDENT_TILT)}
        />
      ) : null}
    </WorldCanvas>
  );
}
