"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Mesh } from "three";
import type { FlowerStage } from "@/lib/types";
import { Model } from "@/components/world/Model";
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
const DROP_FROM = 74; // 물방울이 떨어지기 시작하는 높이(px): 선생님 손의 물뿌리개 아래
const DROP_COUNT = 6;

// 물을 붓는 동안 꽃 위로 떨어지는 물방울. 물뿌리개는 선생님 손에 들려 있다.
function PourDrops({ at }: { at: StagePoint }) {
  const tilt = useTilt();
  const drops = useRef<(Mesh | null)[]>([]);
  const start = useRef<number | null>(null);

  useFrame(({ clock }) => {
    const now = clock.getElapsedTime();
    if (start.current === null) start.current = now;
    const t = now - start.current;
    drops.current.forEach((drop, i) => {
      if (!drop) return;
      const phase = (t * 1.5 + i / DROP_COUNT) % 1;
      drop.visible = t > 0.7; // 물뿌리개를 기울인 뒤부터
      drop.position.set(((i % 3) - 1) * 4, screenHeight(DROP_FROM, tilt) * (1 - phase), 0);
    });
  });

  return (
    <group position={toWorld({ x: at.x, y: at.y }, 0, tilt)}>
      {Array.from({ length: DROP_COUNT }, (_, i) => (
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
  /** true인 동안 꽃 위로 물방울이 떨어진다(물뿌리개는 선생님 손에 있다) */
  pouring?: boolean;
};

const BLOOMED_HEIGHT = 30;
const BED_LIFT = 16; // 화단 흙 높이: 꽃 뿌리가 흙 위에 서도록 띄운다(px). 화단이 작아진 만큼 낮다

// 학교 앞 화단: 화분과 핀 꽃들, 지금 키우는 꽃 한 송이 (docs/screens.md B0, B2).
export function GardenPlot({ at, width, beds = 4, stage, bloomedCount, bloomSlots, currentAt, pouring = false }: GardenPlotProps) {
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
      {pouring ? <PourDrops at={currentAt} /> : null}
    </>
  );
}
