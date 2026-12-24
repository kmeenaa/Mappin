"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

// 도화지가 지금 몇 배로 보이는지. 마우스·손가락 좌표가 배율에 흔들리는 부품(판서 캔버스)이 보정할 때 쓴다.
const StageScaleContext = createContext(1);
export function useStageScale() {
  return useContext(StageScaleContext);
}

// 화면 전체에 깔리는 배경을 꽂는 자리. 도화지(배율이 걸린 영역) 바깥, 화면 전체 크기이다.
const BackdropSlotContext = createContext<HTMLElement | null>(null);
export function useBackdropSlot() {
  return useContext(BackdropSlotContext);
}

const STAGE_WIDTH = 1024;
const STAGE_HEIGHT = 768;
// 어떤 화면 크기에서도 도화지가 화면 가장자리에 붙지 않도록 남기는 최소 여백(화면 픽셀).
export const STAGE_MIN_PADDING = 16;

// 시안과 같은 1024x768 도화지를 화면 크기에 맞춰 줄이거나 늘려 보여준다.
// 지도 그림 위에 놓는 칩, 말뚝, 카드가 그림과 어긋나지 않게 하려는 용도.
// 도화지는 가운데에 두고 최소 여백을 지킨다. 배경(StageBackdrop)은 도화지와 상관없이 화면 전체를 채운다.
export function Stage({ children, className = "bg-sky" }: { children: ReactNode; className?: string }) {
  const [scale, setScale] = useState(1);
  const [backdropSlot, setBackdropSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const update = () =>
      setScale(
        Math.min(
          (window.innerWidth - STAGE_MIN_PADDING * 2) / STAGE_WIDTH,
          (window.innerHeight - STAGE_MIN_PADDING * 2) / STAGE_HEIGHT,
        ),
      );
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return (
    <div className={`fixed inset-0 overflow-hidden ${className}`}>
      <div ref={setBackdropSlot} className="pointer-events-none absolute inset-0" aria-hidden />
      <div
        className="absolute top-1/2 left-1/2 origin-center"
        style={{ width: STAGE_WIDTH, height: STAGE_HEIGHT, transform: `translate(-50%, -50%) scale(${scale})` }}
      >
        <BackdropSlotContext.Provider value={backdropSlot}>
          <StageScaleContext.Provider value={scale}>{children}</StageScaleContext.Provider>
        </BackdropSlotContext.Provider>
      </div>
    </div>
  );
}
