"use client";

import type { ReactNode } from "react";
import { AnimatedModel } from "@/components/world/AnimatedModel";
import { WorldCanvas, type WorldStatus } from "@/components/world/WorldCanvas";
import type { StagePoint } from "@/components/world/islandLayout";
import { STUDENT_ANIMALS, STUDENT_ANIMAL_INFO, type StudentAnimal } from "@/content/students";

const CAST_TILT = (5 * Math.PI) / 180; // 학생처럼 거의 정면에서 본다

// 반원으로 서 있는 자리(발밑, 도화지 좌표). 양 끝이 가운데보다 살짝 뒤에 선다.
export const CAST_SLOTS: StagePoint[] = [
  { x: 137, y: 300 },
  { x: 287, y: 340 },
  { x: 437, y: 365 },
  { x: 587, y: 365 },
  { x: 737, y: 340 },
  { x: 887, y: 300 },
];
const CAST_HEIGHT = 175;
// 고른 학생이 나와 서는 자리
const FRONT: StagePoint = { x: 512, y: 548 };
const FRONT_HEIGHT = 235;

type StudentCastProps = {
  chosen: StudentAnimal | null;
  onStatus?: (status: WorldStatus) => void;
  /** 3D를 쓸 수 없을 때만 보여줄 그림 */
  fallback?: ReactNode;
};

// A10: 동물 학생 6종이 반원으로 서 있고, 고르면 그 학생이 가운데로 나와 인사한다.
export function StudentCast({ chosen, onStatus, fallback = null }: StudentCastProps) {
  return (
    <WorldCanvas onStatus={onStatus ?? (() => {})} fallback={fallback} tilt={CAST_TILT}>
      {STUDENT_ANIMALS.map((animal, i) => {
        const picked = chosen === animal;
        return (
          <AnimatedModel
            key={animal}
            url={STUDENT_ANIMAL_INFO[animal].modelUrl}
            at={picked ? FRONT : CAST_SLOTS[i]}
            height={picked ? FRONT_HEIGHT : CAST_HEIGHT}
            animation={picked ? "wave" : "idle"}
            occasional={picked ? undefined : { animation: "wave", every: [4, 9] }}
          />
        );
      })}
    </WorldCanvas>
  );
}
