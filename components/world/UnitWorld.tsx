"use client";

import type { ReactNode } from "react";
import type { TeacherLook } from "@/lib/types";
import { VillageScene, type VillageFlower } from "@/components/world/VillageScene";
import { WorldCanvas, type WorldStatus } from "@/components/world/WorldCanvas";
import type { StagePoint } from "@/components/world/islandLayout";

type UnitWorldProps = {
  teacherLook: TeacherLook;
  /** 선생님(나)가 서 있을 자리 (도화지 좌표, 발 위치) */
  teacherFeet: StagePoint;
  /** 차시마다 꽃이 자라는 자리와 단계 */
  flowers: VillageFlower[];
  /** 내 학생이 야외 책상에서 기다리는 자리 */
  studentAt: StagePoint | null;
  onStatus: (status: WorldStatus) => void;
  /** 3D를 쓸 수 없을 때만 보여줄 그림 */
  fallback: ReactNode;
};

// 단원 지도의 마을 장면. 3D는 공간과 캐릭터만 맡고, 말뚝 번호, 말풍선, 카드는 화면(HTML)에 있다.
export function UnitWorld({ teacherLook, teacherFeet, flowers, studentAt, onStatus, fallback }: UnitWorldProps) {
  return (
    <WorldCanvas onStatus={onStatus} fallback={fallback}>
      <VillageScene teacherLook={teacherLook} teacherFeet={teacherFeet} flowers={flowers} studentAt={studentAt} />
    </WorldCanvas>
  );
}
