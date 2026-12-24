"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { OrthographicCamera } from "@react-three/drei";
import { ModelBoundary } from "@/components/world/ModelBoundary";
import { STAGE_H, STAGE_W, TILT } from "@/components/world/islandLayout";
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
const GIVE_UP_MS = 15000; // 이만큼 기다려도 준비되지 않으면 그림으로 대신한다

// 도화지(1024x768)와 겹치는 3D 장면. 준비되는 동안에는 아무것도 그리지 않고,
// 준비되면 화면이 켜진다. 실패하면 그림(fallback)을 보여준다.
const STAGE_SIZE = { width: STAGE_W, height: STAGE_H };
const ORIGIN: [number, number, number] = [0, 0, 0];

export function WorldCanvas({ onStatus, fallback, tilt = TILT, size = STAGE_SIZE, target = ORIGIN, children }: WorldCanvasProps) {
  const [status, setStatus] = useState<WorldStatus>("loading");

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
          dpr={[1, 2]}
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
          <ambientLight intensity={1.7} />
          <directionalLight position={[-300, 700, 500]} intensity={1.1} />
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
