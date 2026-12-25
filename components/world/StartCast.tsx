"use client";

import type { ReactNode } from "react";
import { AnimatedModel } from "@/components/world/AnimatedModel";
import { WorldCanvas } from "@/components/world/WorldCanvas";
import { screenHeight, STAGE_H, STAGE_W } from "@/components/world/islandLayout";
import { STUDENT_ANIMALS, STUDENT_ANIMAL_INFO } from "@/content/students";

const START_TILT = (5 * Math.PI) / 180; // 학생처럼 거의 정면에서 본다
const SPACING = 84; // 동물 사이 간격(px)
const ANIMAL_HEIGHT = 100;
const CENTER_SHIFT = -17; // 다람쥐 꼬리가 한쪽으로 길어 눈에 보이는 줄이 치우치므로 그만큼 옮겨 칠판 가운데에 맞춘다(px)

type StartCastProps = {
  size: { width: number; height: number };
  /** 3D를 쓸 수 없을 때만 보여줄 그림 */
  fallback: ReactNode;
};

// 첫 화면: 동물 학생 6종이 한 줄로 서서 가끔 손을 흔든다.
export function StartCast({ size, fallback }: StartCastProps) {
  return (
    <WorldCanvas
      onStatus={() => {}}
      fallback={fallback}
      tilt={START_TILT}
      size={size}
      target={[0, screenHeight(size.height / 2 - 8, START_TILT), 0]}
    >
      {STUDENT_ANIMALS.map((animal, i) => (
        <AnimatedModel
          key={animal}
          url={STUDENT_ANIMAL_INFO[animal].modelUrl}
          at={{ x: STAGE_W / 2 + CENTER_SHIFT + (i - (STUDENT_ANIMALS.length - 1) / 2) * SPACING, y: STAGE_H / 2 }}
          height={ANIMAL_HEIGHT}
          animation="idle"
          occasional={{ animation: "wave", every: [4 + (i % 3), 9 + (i % 4)] }}
        />
      ))}
    </WorldCanvas>
  );
}
