"use client";

import type { ReactNode } from "react";
import { AnimatedModel } from "@/components/world/AnimatedModel";
import { WorldCanvas } from "@/components/world/WorldCanvas";
import {
  screenHeight,
  STAGE_H,
  STAGE_W,
} from "@/components/world/islandLayout";

const PREVIEW_TILT = (6 * Math.PI) / 180; // 학생처럼 거의 정면에서 본다
const ORIGIN = { x: STAGE_W / 2, y: STAGE_H / 2 }; // 월드 원점(발밑 가운데)

type TeacherPreviewProps = {
  url: string;
  size: { width: number; height: number };
  /** 3D를 쓸 수 없을 때만 보여줄 그림 */
  fallback: ReactNode;
};

// A5에서 고를 선생님을 서서 가만히 있다가 가끔 손을 흔드는 모습으로 보여준다.
export function TeacherPreview({ url, size, fallback }: TeacherPreviewProps) {
  const bodyHeight = size.height - 16;
  return (
    // 3D 캔버스는 가장 가까운 relative 상자 안에 그려지므로 크기를 가진 상자로 감싼다.
    <div
      className="relative"
      style={{ width: size.width, height: size.height }}
    >
      <WorldCanvas
        onStatus={() => {}}
        fallback={fallback}
        tilt={PREVIEW_TILT}
        size={size}
        target={[0, screenHeight(size.height / 2 - 8, PREVIEW_TILT), 0]}
      >
        <AnimatedModel
          url={url}
          at={ORIGIN}
          height={bodyHeight}
          animation="idle"
          occasional={{ animation: "wave", every: [4, 8] }}
        />
      </WorldCanvas>
    </div>
  );
}
