"use client";

import type { ReactNode } from "react";
import type { TeacherLook } from "@/lib/types";
import { IslandScene } from "@/components/world/IslandScene";
import { WorldCanvas, type WorldStatus } from "@/components/world/WorldCanvas";
import type { StagePoint } from "@/components/world/islandLayout";

export type { WorldStatus };

type HomeWorldProps = {
  /** 선생님(나)가 서 있을 자리 (도화지 좌표, 발 위치) */
  teacherFeet: StagePoint;
  teacherLook: TeacherLook;
  onStatus: (status: WorldStatus) => void;
  /** 3D를 쓸 수 없을 때만 보여줄 그림 */
  fallback: ReactNode;
};

// 홈의 과학 섬 장면. 3D는 공간과 캐릭터만 맡고, 구역 버튼과 이름표는 화면(HTML)에 있다.
export function HomeWorld({ teacherFeet, teacherLook, onStatus, fallback }: HomeWorldProps) {
  return (
    <WorldCanvas onStatus={onStatus} fallback={fallback}>
      <IslandScene teacherLook={teacherLook} teacherFeet={teacherFeet} />
    </WorldCanvas>
  );
}
