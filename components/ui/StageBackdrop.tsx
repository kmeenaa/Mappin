"use client";

import Image from "next/image";
import { createPortal } from "react-dom";
import { useBackdropSlot } from "@/components/ui/Stage";

type StageBackdropProps = {
  /** "scene": 흐린 자연 풍경(기본). "pattern": 이어 붙이는 노란 마름모 무늬(수업 화면 노트~확인 문제). "flowers": 이어 붙이는 연두색 꽃 무늬(가입, 숲) */
  variant?: "scene" | "pattern" | "flowers" | "grass";
};

// 화면 뒤에 깔리는 흐린 배경 (Figma 배경/장면). Stage 안에서 쓰면 도화지가 아니라 화면 전체를 채운다.
export function StageBackdrop({ variant = "scene" }: StageBackdropProps) {
  const slot = useBackdropSlot();
  if (!slot) return null;
  return createPortal(
    variant === "grass" ? (
      // 잔디색의 마름모 무늬 타일. 원근이나 땅의 느낌이 나지 않는 평평한 장식 무늬(단원 지도)
      <div
        className="absolute inset-0 bg-[#a9d483]"
        style={{ backgroundImage: "url(/images/bg-meadow-diamond.svg)", backgroundSize: "30px 30px", backgroundRepeat: "repeat" }}
      />
    ) : variant === "flowers" ? (
      <div
        className="absolute inset-0"
        style={{ backgroundImage: "url(/images/bg-flowers.svg)", backgroundSize: "210px 210px", backgroundRepeat: "repeat" }}
      />
    ) : variant === "pattern" ? (
      // 450px 한 장을 타일처럼 이어 붙인다. 화면이 커져도 무늬 크기는 그대로라 어디서든 끊기지 않는다.
      <div
        className="absolute inset-0"
        style={{ backgroundImage: "url(/images/bg-pattern.svg)", backgroundSize: "16px 16px", backgroundRepeat: "repeat" }}
      />
    ) : (
      <>
        <Image src="/images/bg-scene.svg" alt="" fill sizes="100vw" className="object-cover object-bottom" priority />
        <div className="absolute inset-0 bg-paper/35" />
      </>
    ),
    slot,
  );
}
