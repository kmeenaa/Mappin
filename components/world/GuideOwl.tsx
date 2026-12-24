"use client";

import { useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { Model } from "@/components/world/Model";
import { WorldCanvas, type WorldStatus } from "@/components/world/WorldCanvas";
import { screenHeight, STAGE_H, STAGE_W } from "@/components/world/islandLayout";

const GUIDE_SIZE = 80; // 교장선생님 버튼 한 변(px)
const OWL_HEIGHT = 70; // 부엉이가 화면에서 차지하는 높이(px)
const GUIDE_TILT = (6 * Math.PI) / 180; // 학생처럼 거의 정면에서 본다
const ORIGIN = { x: STAGE_W / 2, y: STAGE_H / 2 }; // 월드 원점(발밑 가운데)

// 가만히 서 있지 않고 숨 쉬듯 살짝 오르내리며 좌우로 고개를 갸웃한다.
export function Idle({ children }: { children: ReactNode }) {
  const group = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!group.current) return;
    const t = clock.getElapsedTime();
    group.current.position.y = Math.sin(t * 1.8) * 1.5;
    group.current.rotation.y = Math.sin(t * 0.9) * 0.18;
  });
  return <group ref={group}>{children}</group>;
}

type GuideOwlProps = {
  /** 3D를 쓸 수 없을 때만 보여줄 그림 */
  fallback: ReactNode;
  onStatus?: (status: WorldStatus) => void;
};

// 교장선생님 부엉이. 누르는 건 바깥 HTML 버튼이 하고, 이 그림은 누름을 받지 않는다.
export function GuideOwl({ fallback, onStatus }: GuideOwlProps) {
  return (
    <WorldCanvas
      onStatus={onStatus ?? (() => {})}
      fallback={fallback}
      tilt={GUIDE_TILT}
      size={{ width: GUIDE_SIZE, height: GUIDE_SIZE }}
      target={[0, screenHeight(GUIDE_SIZE / 2 - 4, GUIDE_TILT), 0]}
    >
      <Idle>
        <Model url="/models/owl.glb" at={ORIGIN} size={{ height: OWL_HEIGHT }} shadow={false} />
      </Idle>
    </WorldCanvas>
  );
}
