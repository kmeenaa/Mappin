"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import {
  Group,
  LoopOnce,
  MathUtils,
  Vector3,
  type AnimationAction,
} from "three";
import type { TeacherLook } from "@/lib/types";
import { TEACHER_MODEL_URL } from "@/lib/teachers";
import { fitModel, GroundShadow } from "@/components/world/Model";
import { ModelBoundary } from "@/components/world/ModelBoundary";
import { toWorld, type StagePoint } from "@/components/world/islandLayout";

const TEACHER_URL = TEACHER_MODEL_URL;
const DEFAULT_HEIGHT = 130; // 화면에서 보이는 키(px). 홈 시안의 선생님 그림과 같다.
const WALK_SPEED = 230; // px/초. 1초 안팎에 구역 사이를 걷는다.
const WAVE_EVERY = [4, 8]; // 가만히 서 있는 동안 이 초 사이마다 한 번 손을 흔든다.

function nextWaveIn() {
  return WAVE_EVERY[0] + Math.random() * (WAVE_EVERY[1] - WAVE_EVERY[0]);
}

// 지금 동작에서 다음 동작으로 부드럽게 바꾼다.
function switchTo(
  current: { current: AnimationAction | null },
  next: AnimationAction | null | undefined,
) {
  if (!next || next === current.current) return;
  current.current?.fadeOut(0.2);
  next.reset().fadeIn(0.2).play();
  current.current = next;
}

// wave 같은 동작은 한 번만 하고 마지막 자세에서 멈춘다.
function clampOnce(action: AnimationAction | null | undefined) {
  if (!action) return;
  action.setLoop(LoopOnce, 1);
  action.clampWhenFinished = true;
}

function Loaded({
  look,
  feet,
  height,
}: {
  look: TeacherLook;
  feet: StagePoint;
  height: number;
}) {
  const gltf = useGLTF(TEACHER_URL[look]);
  const fitted = useMemo(
    () => fitModel(gltf.scene, { height }),
    [gltf, height],
  );
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const { actions, mixer } = useAnimations(gltf.animations, body);
  const position = useRef(new Vector3(...toWorld(feet)));
  const target = useRef(new Vector3(...toWorld(feet)));
  const yaw = useRef(0);
  const current = useRef<AnimationAction | null>(null);
  const walking = useRef(false);
  const waving = useRef(false);
  const idleFor = useRef(0);
  const waveAt = useRef(nextWaveIn());

  useEffect(() => {
    target.current.set(...toWorld(feet));
  }, [feet]);

  useEffect(() => {
    const idle = actions.idle;
    idle?.reset().fadeIn(0.2).play();
    current.current = idle ?? null;
  }, [actions]);

  // wave는 한 번만 하고 끝나면 idle로 돌아온다.
  useEffect(() => {
    const onFinished = (event: { action: AnimationAction }) => {
      if (event.action !== actions.wave) return;
      waving.current = false;
      if (!walking.current) switchTo(current, actions.idle);
    };
    clampOnce(actions.wave);
    mixer.addEventListener("finished", onFinished);
    return () => mixer.removeEventListener("finished", onFinished);
  }, [mixer, actions]);

  useFrame((_, delta) => {
    const dir = target.current.clone().sub(position.current);
    const distance = dir.length();
    const moving = distance > 2;
    if (moving) {
      const step = Math.min(distance, WALK_SPEED * delta);
      position.current.add(dir.normalize().multiplyScalar(step));
      const wanted = Math.atan2(dir.x, dir.z);
      let diff = wanted - yaw.current;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      yaw.current += diff * Math.min(1, delta * 12);
    } else {
      // 멈추면 화면 쪽(학생을 보는 쪽)을 바라본다.
      yaw.current = MathUtils.lerp(yaw.current, 0, Math.min(1, delta * 6));
    }
    if (root.current) {
      root.current.position.copy(position.current);
      root.current.rotation.y = yaw.current;
    }
    if (moving !== walking.current) {
      walking.current = moving;
      waving.current = false;
      idleFor.current = 0;
      waveAt.current = nextWaveIn();
      switchTo(current, moving ? actions.walk : actions.idle);
    }
    if (!moving && !waving.current && actions.wave) {
      idleFor.current += delta;
      if (idleFor.current >= waveAt.current) {
        idleFor.current = 0;
        waveAt.current = nextWaveIn();
        waving.current = true;
        switchTo(current, actions.wave);
      }
    }
  });

  return (
    <group ref={root}>
      <GroundShadow radius={26} />
      <group ref={body} scale={fitted.scale}>
        <primitive object={fitted.object} position={fitted.offset} />
      </group>
    </group>
  );
}

// 모델이 안 불러와지면 기본 도형(캡슐)이 같은 자리에 선다.
function Placeholder({ feet }: { feet: StagePoint }) {
  const [x, , z] = toWorld(feet);
  return (
    <mesh position={[x, 50, z]}>
      <capsuleGeometry args={[22, 60, 6, 12]} />
      <meshStandardMaterial color="#6fae5a" />
    </mesh>
  );
}

export function WalkingTeacher({
  look,
  feet,
  height = DEFAULT_HEIGHT,
}: {
  look: TeacherLook;
  feet: StagePoint;
  height?: number;
}) {
  return (
    <ModelBoundary fallback={<Placeholder feet={feet} />}>
      <Loaded look={look} feet={feet} height={height} />
    </ModelBoundary>
  );
}
