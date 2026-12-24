"use client";

import { createContext, useContext } from "react";
import { TILT } from "@/components/world/islandLayout";

// 장면의 카메라 각도(라디안). WorldCanvas가 정하고, 모델은 이 각도로 자리와 크기를 계산한다.
export const TiltContext = createContext<number>(TILT);

export function useTilt(): number {
  return useContext(TiltContext);
}
