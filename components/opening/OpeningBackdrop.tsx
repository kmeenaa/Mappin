"use client";

import { createPortal } from "react-dom";
import { useBackdropSlot } from "@/components/ui/Stage";

// 장면마다 정해진 별 모양. 글자(시드)가 같으면 언제나 같은 하늘이 그려진다.
function stars(count: number, seed: number) {
  let s = seed;
  const next = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  return Array.from({ length: count }, (_, i) => ({
    left: next() * 100,
    top: next() * 42,
    size: 2 + next() * 3,
    delay: (i % 7) * 0.6,
  }));
}

// 화면 전체에 깔리는 밤하늘의 별. 하늘색(그라데이션)은 Stage의 바탕에 있다.
export function OpeningBackdrop({ count, seed }: { count: number; seed: number }) {
  const slot = useBackdropSlot();
  if (!slot || count === 0) return null;
  return createPortal(
    stars(count, seed).map((star, i) => (
      <span
        key={i}
        className="opening-twinkle absolute rounded-full bg-chalk"
        style={{ left: `${star.left}%`, top: `${star.top}%`, width: star.size, height: star.size, animationDelay: `${star.delay}s` }}
      />
    )),
    slot,
  );
}
