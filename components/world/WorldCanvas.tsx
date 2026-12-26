"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { OrthographicCamera } from "@react-three/drei";
import { ModelBoundary } from "@/components/world/ModelBoundary";
import { STAGE_H, STAGE_W, TILT } from "@/components/world/islandLayout";
import { useStageScale } from "@/components/ui/Stage";
import { TiltContext } from "@/components/world/tilt";

export type WorldStatus = "loading" | "ready" | "failed";

type WorldCanvasProps = {
  /** 3D가 준비됐는지(ready), 못 쓰게 됐는지(failed) 화면에 알린다 */
  onStatus: (status: WorldStatus) => void;
  /** 3D를 쓸 수 없을 때만 보여줄 그림 */
  fallback: ReactNode;
  /** 카메라가 땅을 내려다보는 각도(라디안). 섬 지도는 기본값, 학생처럼 정면으로 볼 장면은 더 낮게 */
  tilt?: number;
  /** 그림이 차지하는 크기(px). 기본은 도화지 전체. 교장선생님처럼 작은 자리에 놓을 때 줄인다 */
  size?: { width: number; height: number };
  /** 카메라가 바라보는 월드 좌표. 기본은 도화지 가운데 땅 */
  target?: [number, number, number];
  /** 확대해서 볼 장면은 그림을 더 촘촘하게 그려 둔다(배). 기본 1 */
  resolutionBoost?: number;
  /** 빛 색(기본은 흰색). 홈처럼 따뜻한 분위기를 낼 때 쓴다 */
  lightColor?: string;
  children: ReactNode;
};

function ReadySignal({ onReady }: { onReady: () => void }) {
  useEffect(() => {
    onReady();
  }, [onReady]);
  return null;
}

// 정사영 카메라라 거리는 크기에 영향이 없다. 각도가 낮은 장면은 땅 위 앞쪽 점이 월드에서 아주 멀리 있으므로 넉넉히 떨어뜨린다.
const CAMERA_DISTANCE = 6000;
const GIVE_UP_MS = 30000; // 이만큼 기다려도 준비되지 않으면 그림으로 대신한다

// 도화지(1024x768)와 겹치는 3D 장면. 준비되는 동안에는 아무것도 그리지 않고,
// 준비되면 화면이 켜진다. 실패하면 그림(fallback)을 보여준다.
const STAGE_SIZE = { width: STAGE_W, height: STAGE_H };
const ORIGIN: [number, number, number] = [0, 0, 0];

export function WorldCanvas({ onStatus, fallback, tilt = TILT, size = STAGE_SIZE, target = ORIGIN, resolutionBoost = 1, lightColor, children }: WorldCanvasProps) {
  const [status, setStatus] = useState<WorldStatus>("loading");
  // 도화지가 화면에 맞춰 커지면 3D 그림도 그만큼 촘촘하게 그려야 흐려지지 않는다. 그림판 한 변은 8000픽셀을 넘기지 않는다.
  const stageScale = useStageScale();
  const device = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const dpr = Math.max(1, Math.min(3, device * stageScale * resolutionBoost, 8000 / Math.max(size.width, size.height)));

  function settle(next: WorldStatus) {
    setStatus(next);
    onStatus(next);
  }

  useEffect(() => {
    if (status !== "loading") return;
    const timer = window.setTimeout(() => {
      setStatus("failed");
      onStatus("failed");
    }, GIVE_UP_MS);
    return () => window.clearTimeout(timer);
  }, [status, onStatus]);

  if (status === "failed") return <>{fallback}</>;

  return (
    <ModelBoundary fallback={null} onError={() => settle("failed")}>
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <Canvas
          flat
          dpr={dpr}
          resize={{ offsetSize: true }}
          gl={{ alpha: true, antialias: true }}
          style={{ width: size.width, height: size.height, pointerEvents: "none" }}
        >
          <OrthographicCamera
            makeDefault
            zoom={1}
            near={1}
            far={12000}
            position={[target[0], target[1] + CAMERA_DISTANCE * Math.sin(tilt), target[2] + CAMERA_DISTANCE * Math.cos(tilt)]}
            onUpdate={(camera) => camera.lookAt(target[0], target[1], target[2])}
          />
          <ambientLight intensity={1.7} color={lightColor} />
          <directionalLight position={[-300, 700, 500]} intensity={1.1} color={lightColor} />
          <TiltContext.Provider value={tilt}>
            <Suspense fallback={null}>
              {children}
              <ReadySignal onReady={() => settle("ready")} />
            </Suspense>
          </TiltContext.Provider>
        </Canvas>
      </div>
    </ModelBoundary>
  );
}
