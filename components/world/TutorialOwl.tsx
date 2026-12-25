"use client";

import type { ReactNode } from "react";
import { Idle } from "@/components/world/GuideOwl";
import { Model } from "@/components/world/Model";
import { WorldCanvas } from "@/components/world/WorldCanvas";
import { screenHeight, STAGE_H, STAGE_W } from "@/components/world/islandLayout";

const OWL_TILT = (6 * Math.PI) / 180; // 학생처럼 거의 정면에서 본다
const ORIGIN = { x: STAGE_W / 2, y: STAGE_H / 2 }; // 월드 원점(발밑 가운데)

type TutorialOwlProps = {
  /** 그림이 차지하는 한 변(px) */
  size: number;
  /** 3D를 쓸 수 없을 때만 보여줄 그림 */
  fallback: ReactNode;
};

// 튜토리얼 첫 장면에서 날아와 앉는 큰 교장선생님. 가만히 있어도 숨 쉬듯 살짝 움직인다.
// 3D 캔버스는 가장 가까운 relative 상자 안에 그려지므로 크기를 가진 상자로 감싼다.
export function TutorialOwl({ size, fallback }: TutorialOwlProps) {
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <WorldCanvas
        onStatus={() => {}}
        fallback={fallback}
        tilt={OWL_TILT}
        size={{ width: size, height: size }}
        target={[0, screenHeight(size / 2 - 4, OWL_TILT), 0]}
      >
        <Idle>
          <Model url="/models/owl.glb" at={ORIGIN} size={{ height: size - 12 }} shadow={false} />
        </Idle>
      </WorldCanvas>
    </div>
  );
}
