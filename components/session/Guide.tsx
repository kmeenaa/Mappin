"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { copy } from "@/content/copy";
import { GuideOwl } from "@/components/world/GuideOwl";

type GuideProps = {
  getLine: () => string;
  activitySignal?: unknown;
  idleMs?: number;
};

export function Guide({ getLine, activitySignal, idleMs = 30000 }: GuideProps) {
  const [line, setLine] = useState<string | null>(null);
  const [idle, setIdle] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  function scheduleIdleTimer() {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setIdle(true), idleMs);
  }

  useEffect(() => {
    scheduleIdleTimer();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activitySignal, idleMs]);

  // 안내창 밖을 누르면 닫는다. 교장선생님 버튼은 아래 handlePress가 직접 처리한다.
  useEffect(() => {
    if (!line) return;
    function handleOutside(event: PointerEvent) {
      const target = event.target as Node;
      if (bubbleRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setLine(null);
    }
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [line]);

  function handlePress() {
    setIdle(false);
    scheduleIdleTimer();
    // 안내창이 떠 있을 때 교장선생님을 다시 누르면 닫기만 한다. 다음 안내로 넘어가지 않는다.
    if (line) {
      setLine(null);
      return;
    }
    setLine(getLine());
  }

  return (
    <div className="relative flex flex-col items-center gap-1">
      {line ? (
        <div ref={bubbleRef} role="status" className="absolute bottom-full left-0 mb-2 w-64 rounded-2xl bg-paper/95 px-4 py-3 text-ink shadow-lg backdrop-blur">
          <p className="text-base">{line}</p>
          <button
            type="button"
            className="mt-1 min-h-11 text-sm text-ink-soft underline"
            onClick={() => setLine(null)}
          >
            {copy.guide.close}
          </button>
        </div>
      ) : null}
      <button
        ref={buttonRef}
        type="button"
        onClick={handlePress}
        aria-label={copy.guide.label}
        className={`relative block h-20 w-20 rounded-full transition-transform ${idle ? "animate-pulse" : ""}`}
      >
        {/* 3D 부엉이. 못 불러오면 예전 그림이 대신 선다 */}
        <GuideOwl fallback={<Image src="/images/guide-sun.svg" alt="" width={64} height={64} className="mx-auto mt-2" />} />
      </button>
      <span className="text-[13px] text-wood-dark">{copy.guide.label}</span>
    </div>
  );
}
