"use client";

import type { ReactNode } from "react";
import type { TeacherLook } from "@/lib/types";
import { HomeVillageScene, type HomeGarden, type WaterJob } from "@/components/world/HomeVillageScene";
import { WorldCanvas, type WorldStatus } from "@/components/world/WorldCanvas";
import { HOME_TILT } from "@/components/world/villageHomeLayout";

export type { WorldStatus };
export type { WaterJob };

type HomeWorldProps = {
  teacherLook: TeacherLook;
  villageStage: 0 | 1 | 2 | 3;
  /** 학교 앞 화단의 지금 꽃 단계, 핀 꽃 수, 물 주는 중인지 */
  garden: HomeGarden | null;
  teacherAct: { animation: string; nonce: number };
  /** 방향키로 선생님을 움직일 수 있는지 */
  controls: boolean;
  /** 물 주기 신호(걸어가서, 붓고, 돌아온다) */
  waterJob: WaterJob | null;
  /** 3D 장면 빛 색(시각에 따라 바뀐다) */
  lightColor?: string;
  onStatus: (status: WorldStatus) => void;
  /** 3D를 쓸 수 없을 때만 보여줄 그림 */
  fallback: ReactNode;
};

// 홈 마을(B0). 3D는 공간과 캐릭터만 맡고, 길, 우체통, 등불, 게시판, 버튼, 말풍선은 화면(HTML)에 있다.
export function HomeWorld({ teacherLook, villageStage, garden, teacherAct, controls, waterJob, lightColor, onStatus, fallback }: HomeWorldProps) {
  return (
    <WorldCanvas onStatus={onStatus} fallback={fallback} tilt={HOME_TILT} resolutionBoost={2} lightColor={lightColor}>
      <HomeVillageScene
        teacherLook={teacherLook}
        villageStage={villageStage}
        garden={garden}
        teacherAct={teacherAct}
        controls={controls}
        waterJob={waterJob}
      />
    </WorldCanvas>
  );
}
