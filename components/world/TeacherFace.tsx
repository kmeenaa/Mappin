"use client";

import type { ReactNode } from "react";
import { AnimatedModel } from "@/components/world/AnimatedModel";
import { WorldCanvas } from "@/components/world/WorldCanvas";
import { screenHeight, STAGE_H, STAGE_W } from "@/components/world/islandLayout";

const FACE_TILT = (6 * Math.PI) / 180; // 정면에서 본다
const ORIGIN = { x: STAGE_W / 2, y: STAGE_H / 2 }; // 월드 원점(발밑 가운데)
const BODY_PER_FRAME = 1.8; // 몸 전체 높이 ÷ 프레임 지름. 클수록 얼굴만 크게 보인다
const BUST_BODY_PER_FRAME = 1.55; // 상반신(머리부터 허리 위까지)이 프레임에 들어오는 크기
const BUST_AT = 0.7;
const FACE_AT = 0.8; // 얼굴 중심이 발에서 몸 높이의 어디쯤인지

type TeacherFaceProps = {
  url: string;
  /** 동그란 프레임의 지름(px) */
  size: number;
  /** 얼굴만(기본) 또는 상반신. 상반신은 몸을 덜 키워서 가슴까지 보인다 */
  framing?: "face" | "bust";
  /** 3D를 쓸 수 없을 때만 보여줄 그림 */
  fallback: ReactNode;
};

// 고른 선생님의 얼굴만 동그라미 안에 보여준다. 같은 모델을 크게 키워 얼굴 쪽을 비춘다.
export function TeacherFace({ url, size, framing = "face", fallback }: TeacherFaceProps) {
  const bodyPerFrame = framing === "bust" ? BUST_BODY_PER_FRAME : BODY_PER_FRAME;
  const centerAt = framing === "bust" ? BUST_AT : FACE_AT;
  const bodyHeight = size * bodyPerFrame;
  return (
    <div className="relative shrink-0 overflow-hidden rounded-full" style={{ width: size, height: size }}>
      <WorldCanvas
        onStatus={() => {}}
        fallback={fallback}
        tilt={FACE_TILT}
        size={{ width: size, height: size }}
        target={[0, screenHeight(bodyHeight * centerAt, FACE_TILT), 0]}
      >
        <AnimatedModel url={url} at={ORIGIN} height={bodyHeight} animation="idle" />
      </WorldCanvas>
    </div>
  );
}
