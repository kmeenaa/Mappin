"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import { Group, LoopOnce, Vector3, type AnimationAction, type Object3D } from "three";
import { fitModel, GroundShadow } from "@/components/world/Model";
import { ModelBoundary } from "@/components/world/ModelBoundary";
import { useTilt } from "@/components/world/tilt";
import {
  screenHeight,
  toWorld,
  type StagePoint,
} from "@/components/world/islandLayout";

type Occasional = { animation: string; every: [number, number] }; // every: 이 초 사이마다 한 번
// 기본 동작 위에 얹는 자세. 동작 전체를 재생하지 않고, 한 장면(holdAt초)에 멈춰 둔 자세를
// 천천히 섞어 올렸다가 천천히 내린다. 예: 앉아 있는 학생이 손을 드는 자세.
type Overlay = {
  animation: string;
  active: boolean;
  holdAt: number; // 이 시각의 자세를 쓴다(초)
  rise: number; // 다 섞이기까지 걸리는 시간(초)
  fall: number; // 다 빠지기까지 걸리는 시간(초)
  minHold: number; // 한 번 올리면 적어도 이만큼은 유지한다(초)
};
// 손에 쥐는 물건(연필 등). 손뼈에 붙여서 동작을 따라 움직인다. length는 물건의 긴 쪽을 캐릭터 키의 몇 배로 할지
export type HeldItem = {
  url: string;
  bone: string;
  length: number;
  /** true면 크기와 방향을 만지지 않고 손 자리(뼈)에 그대로 붙인다. 손 자리에 맞춰 만든 물건용 */
  native?: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
};
type Props = {
  url: string;
  at: StagePoint;
  height: number;
  animation: string;
  occasional?: Occasional; // 기본 동작 사이사이에 한 번씩 하는 동작
  overlay?: Overlay;
  /** 손에 쥐는 물건. 없으면 빈손 */
  hold?: HeldItem;
  /** nonce가 바뀔 때마다 이 동작을 한 번 한다(학생을 눌렀을 때 손 흔들기처럼) */
  burst?: { animation: string; nonce: number };
  rotationY?: number;
  lift?: number;
  /** 발밑 그림자. 기본은 켠다 */
  shadow?: boolean;
};

function randomBetween([min, max]: [number, number]) {
  return min + Math.random() * (max - min);
}

// 한 번만 하고 마지막 자세에서 멈추는 동작으로 바꾼다.
function clampOnce(action: AnimationAction | null | undefined) {
  if (!action) return;
  action.setLoop(LoopOnce, 1);
  action.clampWhenFinished = true;
}

// 시간을 멈추고 한 장면의 자세로 둔다.
function freezeAt(action: AnimationAction, time: number) {
  action.paused = true;
  action.time = time;
}

function switchTo(
  current: { current: AnimationAction | null },
  next: AnimationAction | null | undefined,
) {
  if (!next || next === current.current) return;
  current.current?.fadeOut(0.2);
  next.reset().fadeIn(0.2).play();
  current.current = next;
}

// 손뼈에 물건을 붙인다. 물건이 안 불러와져도 학생은 그대로 보인다(빈손).
function HeldProp({ root, body, hold, worldHeight }: { root: Object3D; body: RefObject<Group | null>; hold: HeldItem; worldHeight: number }) {
  const gltf = useGLTF(hold.url);
  useEffect(() => {
    const bone = root.getObjectByName(hold.bone);
    if (!bone) return;
    body.current?.updateWorldMatrix(true, true);
    const boneScale = bone.getWorldScale(new Vector3()).x || 1;
    const item = gltf.scene.clone(true);
    if (hold.native) {
      bone.add(item);
      return () => {
        bone.remove(item);
      };
    }
    const wrap = new Group();
    // 물건 모델의 긴 쪽은 1.9(연필). 손뼈의 크기가 얼마든 캐릭터 키 기준의 길이가 되게 맞춘다
    wrap.scale.setScalar((hold.length * worldHeight) / (1.9 * boneScale));
    if (hold.position) wrap.position.set(...hold.position);
    if (hold.rotation) wrap.rotation.set(...hold.rotation);
    wrap.add(item);
    bone.add(wrap);
    return () => {
      bone.remove(wrap);
    };
  }, [root, body, hold, gltf, worldHeight]);
  return null;
}

function Loaded({
  url,
  at,
  height,
  animation,
  occasional,
  overlay,
  hold,
  burst,
  rotationY = 0,
  lift = 0,
  shadow = true,
}: Props) {
  const gltf = useGLTF(url);
  const tilt = useTilt();
  const fitted = useMemo(
    () => fitModel(gltf.scene, { height }, tilt),
    [gltf, height, tilt],
  );
  const body = useRef<Group>(null);
  const { actions, mixer } = useAnimations(gltf.animations, body);
  const current = useRef<AnimationAction | null>(null);
  const waiting = useRef(0);
  const waitFor = useRef(occasional ? randomBetween(occasional.every) : 0);
  const playingExtra = useRef(false);
  const oneShot = useRef<AnimationAction | null>(null);
  const overlayWeight = useRef(0);
  const overlayHeld = useRef(0); // 올린 뒤 흐른 시간(초)
  const overlayOn = useRef(false);

  const baseName = animation;
  const extraName = occasional?.animation;

  useEffect(() => {
    const base = actions[baseName] ?? Object.values(actions)[0] ?? null;
    // 기본 동작이 바뀌면(서 있다가 걷기 시작) 하던 사이사이 동작은 곧바로 접는다
    for (const action of Object.values(actions)) if (action && action !== base) action.fadeOut(0.15);
    playingExtra.current = false;
    oneShot.current = null;
    waiting.current = 0;
    base?.reset().fadeIn(0.2).play();
    current.current = base;
    return () => {
      base?.fadeOut(0.2);
    };
  }, [actions, baseName]);

  // 사이사이 동작은 한 번 하고 끝나면 기본 동작으로 돌아온다.
  useEffect(() => {
    if (!extraName) return;
    const extra = actions[extraName];
    clampOnce(extra);
    const onFinished = (event: { action: AnimationAction }) => {
      if (event.action !== extra && event.action !== oneShot.current) return;
      oneShot.current = null;
      playingExtra.current = false;
      switchTo(current, actions[baseName]);
    };
    mixer.addEventListener("finished", onFinished);
    return () => mixer.removeEventListener("finished", onFinished);
  }, [mixer, actions, baseName, extraName]);

  // 밖에서 누른 신호로 하는 동작. 이미 다른 동작을 하는 중이면 그 동작이 끝난 뒤가 아니라 건너뛴다.
  const burstNonce = burst?.nonce ?? 0;
  useEffect(() => {
    if (!burst || burstNonce === 0 || playingExtra.current) return;
    const action = actions[burst.animation];
    if (!action) return;
    clampOnce(action);
    oneShot.current = action;
    playingExtra.current = true;
    switchTo(current, action);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [burstNonce]);

  useFrame((_, delta) => {
    if (overlay) {
      const pose = actions[overlay.animation];
      const base = actions[baseName];
      if (pose && base) {
        const weight = overlayWeight.current;
        // 올리는 중이거나, 올린 지 minHold가 안 지났으면 계속 올려 둔다.
        const wantUp = overlay.active || (weight > 0 && overlayHeld.current < overlay.minHold);
        if (wantUp) {
          overlayHeld.current += delta;
          overlayWeight.current = Math.min(1, weight + delta / overlay.rise);
        } else {
          overlayWeight.current = Math.max(0, weight - delta / overlay.fall);
          if (overlayWeight.current === 0) overlayHeld.current = 0;
        }

        const w = overlayWeight.current;
        const eased = w * w * (3 - 2 * w); // 시작과 끝이 부드럽게
        if (w > 0) {
          if (!overlayOn.current) {
            pose.reset().play();
            freezeAt(pose, overlay.holdAt);
            overlayOn.current = true;
          }
          pose.setEffectiveWeight(eased);
          base.setEffectiveWeight(1 - eased);
        } else if (overlayOn.current) {
          pose.stop();
          base.setEffectiveWeight(1);
          overlayOn.current = false;
        }
      }
    }

    if (playingExtra.current) return;

    // 기본 동작이 안 돌고 있으면 다시 시작한다. 모델이 막 뜬 순간에 동작 목록이 비어 있으면
    // 처음 한 번의 시작이 빠져서, 앉은 자세 대신 팔을 벌린 기본 자세로 남는 일이 있었다.
    const base = actions[baseName];
    if (base && !base.isRunning()) {
      base.reset().fadeIn(0.2).play();
      current.current = base;
    }

    if (!occasional) return;
    const extra = actions[occasional.animation];
    if (!extra) return;
    waiting.current += delta;
    if (waiting.current >= waitFor.current) {
      waiting.current = 0;
      waitFor.current = randomBetween(occasional.every);
      playingExtra.current = true;
      switchTo(current, extra);
    }
  });

  return (
    <group position={toWorld(at, 0, tilt)} rotation={[0, rotationY, 0]}>
      {shadow ? <GroundShadow radius={fitted.footprint * 0.5} /> : null}
      <group
        ref={body}
        position={[0, screenHeight(lift, tilt), 0]}
        scale={fitted.scale}
      >
        <primitive object={fitted.object} position={fitted.offset} />
      </group>
      {hold ? <HeldProp root={fitted.object} body={body} hold={hold} worldHeight={screenHeight(height, tilt)} /> : null}
    </group>
  );
}

// 모델이 안 불러와지면 같은 자리에 기본 도형(캡슐)이 선다.
function Placeholder({ at, height }: { at: StagePoint; height: number }) {
  const tilt = useTilt();
  const [x, , z] = toWorld(at, 0, tilt);
  return (
    <mesh position={[x, screenHeight(height, tilt) / 2, z]}>
      <capsuleGeometry args={[height * 0.22, height * 0.5, 6, 12]} />
      <meshStandardMaterial color="#e0aa72" />
    </mesh>
  );
}

// 애니메이션이 있는 모델(학생 등)을 한 자리에 세운다.
export function AnimatedModel(props: Props) {
  return (
    <ModelBoundary
      fallback={<Placeholder at={props.at} height={props.height} />}
    >
      <Loaded {...props} />
    </ModelBoundary>
  );
}
