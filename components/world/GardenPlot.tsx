"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import type { Group, Mesh } from "three";
import type { FlowerStage } from "@/lib/types";
import { fitModel, Model } from "@/components/world/Model";
import { ModelBoundary } from "@/components/world/ModelBoundary";
import { useTilt } from "@/components/world/tilt";
import { screenHeight, toWorld, type StagePoint } from "@/components/world/islandLayout";

const GARDEN_MODELS = "/models/garden";
// 꽃 단계 -> 모델. 씨앗도 첫 새싹을 작게 보여 준다(Figma "처음" 화단). 꽃 종류는 1종(별꽃).
const FLOWER_BY_STAGE: Record<FlowerStage, { model: string; height: number }> = {
  seed: { model: "flower-stella-stage1", height: 18 },
  sprout: { model: "flower-stella-stage1", height: 24 },
  leaf: { model: "flower-stella-stage2", height: 34 },
  bud: { model: "flower-stella-stage3", height: 42 },
  bloom: { model: "flower-stella-stage4", height: 50 },
};
const CAN_HEIGHT = 36;
const CAN_LIFT = 46; // 물뿌리개가 화단 위에 떠 있는 높이(px)
const POUR_SECONDS = 2; // 물 주는 연출 길이 (B2: 약 2초)

// 물뿌리개: 화단 위에서 앞으로 기울이고 물방울을 떨어뜨린다. 연출이 끝나면 화면이 알아서 내린다.
function WateringCan({ at }: { at: StagePoint }) {
  const gltf = useGLTF(`${GARDEN_MODELS}/watering-can.glb`);
  const tilt = useTilt();
  const fitted = useMemo(() => fitModel(gltf.scene, { height: CAN_HEIGHT }, tilt), [gltf, tilt]);
  const can = useRef<Group>(null);
  const drops = useRef<(Mesh | null)[]>([]);
  const start = useRef<number | null>(null);

  useFrame(({ clock }) => {
    const now = clock.getElapsedTime();
    if (start.current === null) start.current = now;
    const t = now - start.current;
    // 0~0.4초 기울이기, 마지막 0.4초 되돌리기
    const lean = Math.min(1, t / 0.4, Math.max(0, (POUR_SECONDS - t) / 0.4));
    if (can.current) can.current.rotation.z = -0.7 * lean;
    drops.current.forEach((drop, i) => {
      if (!drop) return;
      const phase = (t * 1.6 + i / drops.current.length) % 1;
      drop.visible = lean > 0.8;
      drop.position.set(-fitted.footprint * 0.55 + (i % 2) * 2, screenHeight(CAN_LIFT - 6, tilt) * (1 - phase), 0);
    });
  });

  return (
    <group position={toWorld({ x: at.x + 26, y: at.y + 2 }, 0, tilt)}>
      <group position={[0, screenHeight(CAN_LIFT, tilt), 0]}>
        <group ref={can}>
          <group scale={fitted.scale}>
            <primitive object={fitted.object} position={fitted.offset} />
          </group>
        </group>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh
            key={i}
            ref={(m) => {
              drops.current[i] = m;
            }}
            visible={false}
          >
            <sphereGeometry args={[1.8, 8, 8]} />
            <meshBasicMaterial color="#6cc4f0" />
          </mesh>
        ))}
      </group>
    </group>
  );
}

type GardenPlotProps = {
  /** 화분이 놓이는 자리(발)와 가로 크기 */
  at: StagePoint;
  width: number;
  /** 이어 붙이는 작은 화단 수. 각각 전체 가로의 1/beds */
  beds?: number;
  stage: FlowerStage;
  /** 지금까지 핀 꽃 수와 그 꽃을 세우는 자리들 */
  bloomedCount: number;
  bloomSlots: StagePoint[];
  /** 지금 키우는 꽃이 서는 자리 */
  currentAt: StagePoint;
  /** true인 동안 물뿌리개가 물을 준다 */
  watering?: boolean;
};

const BLOOMED_HEIGHT = 30;
const BED_LIFT = 16; // 화단 흙 높이: 꽃 뿌리가 흙 위에 서도록 띄운다(px). 화단이 작아진 만큼 낮다

// 학교 앞 화단: 화분과 핀 꽃들, 지금 키우는 꽃 한 송이 (docs/screens.md B0, B2).
export function GardenPlot({ at, width, beds = 4, stage, bloomedCount, bloomSlots, currentAt, watering = false }: GardenPlotProps) {
  const bloomed = bloomSlots.slice(0, Math.min(bloomedCount, bloomSlots.length));
  return (
    <>
      {/* 작은 화단 여러 개를 이어 붙여 긴 화단처럼 보이게 한다 */}
      {Array.from({ length: beds }, (_, i) => (
        <Model
          key={i}
          url="/models/environment/square-planter-bed-web.glb"
          at={{ x: at.x - width / 2 + (width / beds) * (i + 0.5), y: at.y }}
          size={{ width: width / beds }}
        />
      ))}
      {bloomed.map((slot, i) => (
        <Model
          key={i}
          url={`${GARDEN_MODELS}/${FLOWER_BY_STAGE.bloom.model}.glb`}
          at={slot}
          size={{ height: BLOOMED_HEIGHT }}
          shadow={false}
          lift={BED_LIFT}
        />
      ))}
      <Model
        url={`${GARDEN_MODELS}/${FLOWER_BY_STAGE[stage].model}.glb`}
        at={currentAt}
        size={{ height: FLOWER_BY_STAGE[stage].height }}
        shadow={false}
        lift={BED_LIFT}
      />
      {watering ? (
        <ModelBoundary fallback={null}>
          <WateringCan at={currentAt} />
        </ModelBoundary>
      ) : null}
    </>
  );
}
