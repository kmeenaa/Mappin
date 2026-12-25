"use client";

import type { ReactNode } from "react";
import { studentModelUrl } from "@/content/students";
import { useStudentAnimal } from "@/stores/studentStore";
import { AnimatedModel } from "@/components/world/AnimatedModel";
import { WorldCanvas, type WorldStatus } from "@/components/world/WorldCanvas";
import { screenHeight, STAGE_H, STAGE_W } from "@/components/world/islandLayout";

const WAVE_TILT = (6 * Math.PI) / 180; // 학생처럼 거의 정면에서 본다
const ORIGIN = { x: STAGE_W / 2, y: STAGE_H / 2 }; // 월드 원점(발밑 가운데)

type StudentWaveProps = {
  /** 그림이 차지하는 크기(px) */
  size: { width: number; height: number };
  /** 3D를 쓸 수 없을 때만 보여줄 그림 */
  fallback: ReactNode;
  onStatus?: (status: WorldStatus) => void;
};

// 서서 손을 흔드는 학생. 수업 마무리처럼 학생만 보여줄 때 쓴다.
export function StudentWave({ size, fallback, onStatus }: StudentWaveProps) {
  const animal = useStudentAnimal();
  const bodyHeight = size.height - 16;
  return (
    <WorldCanvas
      onStatus={onStatus ?? (() => {})}
      fallback={fallback}
      tilt={WAVE_TILT}
      size={size}
      target={[0, screenHeight(size.height / 2 - 8, WAVE_TILT), 0]}
    >
      <AnimatedModel url={studentModelUrl(animal)} at={ORIGIN} height={bodyHeight} animation="wave" />
    </WorldCanvas>
  );
}
