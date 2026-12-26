"use client";

import { useEffect, useMemo, useState } from "react";
import { copy } from "@/content/copy";
import type { Quiz } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { QuizSheet, type SheetItemView } from "@/components/quiz/QuizSheet";
import { StudentWorld } from "@/components/world/StudentWorld";
import { preloadPencil, startPencil, stopPencil } from "@/lib/sound/sfx";

const TICK_MS = 200;

// 학생 패널 (Figma 8:106 오른쪽 아래). 학생은 패널 안쪽에 앉는다.
const PANEL_SEAT = { x: 848, y: 662 };
const PANEL_SCALE = 0.45;

type SolveSceneProps = {
  quiz: Quiz;
  title: string;
  name: string;
  /** 푸는 장면의 길이 */
  totalMs: number;
  /** 서버에서 답이 와서 장면을 시작한 시각. 아직이면 null */
  startedAt: number | null;
  /** 다시 풀 때: 이 문제만 새로 쓴다 */
  retryItemId?: string | null;
  failed: boolean;
  onRetry: () => void;
  onGrade: () => void;
};

// 학생이 시험지를 푸는 장면. 쪽지시험(D2)과 확인 문제(C5)가 함께 쓴다.
export function SolveScene({ quiz, title, name, totalMs, startedAt, retryItemId = null, failed, onRetry, onGrade }: SolveSceneProps) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (startedAt === null) return;
    const timer = window.setInterval(() => {
      const next = Math.min(Date.now() - startedAt, totalMs);
      setElapsed(next);
      if (next >= totalMs) window.clearInterval(timer);
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [startedAt, totalMs]);

  const solving = startedAt !== null && elapsed < totalMs;
  const doneThinking = startedAt !== null && elapsed >= totalMs;

  // 학생이 답을 쓰는 동안 연필 소리를 낸다
  useEffect(() => {
    preloadPencil();
  }, []);
  useEffect(() => {
    if (!solving) return;
    startPencil();
    return () => stopPencil();
  }, [solving]);

  // 푸는 순서대로 한 문제씩 쓴다. 다시 풀 때는 그 문제만 쓰고 나머지는 이미 써 둔 채로 둔다.
  const items: SheetItemView[] = useMemo(() => {
    const toSolve = quiz.items.filter((it) => (retryItemId ? it.itemId === retryItemId : true));
    const step = totalMs / (toSolve.length + 1);
    const written = startedAt === null ? 0 : Math.floor(elapsed / step);
    return quiz.items.map((item) => {
      const order = toSolve.findIndex((it) => it.itemId === item.itemId);
      if (order === -1) return { item, state: "shown" as const };
      if (startedAt === null) return { item, state: "blank" as const };
      if (doneThinking || order < written) return { item, state: "shown" as const };
      return { item, state: order === written ? ("thinking" as const) : ("blank" as const) };
    });
  }, [quiz, retryItemId, totalMs, startedAt, elapsed, doneThinking]);

  return (
    <>
      <QuizSheet title={title} name={name} items={items} />

      {/* 아래: 진행 막대와 상태. 다 풀면 채점하러 가는 버튼이 된다 */}
      <div className="absolute bottom-[22px] left-[76px] flex h-14 items-center gap-4">
        {failed ? (
          <Button onClick={onRetry}>{copy.quiz.solveFailed}</Button>
        ) : doneThinking ? (
          <Button onClick={onGrade}>{copy.quiz.toGrading}</Button>
        ) : (
          <>
            <div className="h-3 w-[400px] overflow-hidden rounded-full bg-cream">
              <div className="h-full rounded-full bg-leaf" style={{ width: `${(elapsed / totalMs) * 100}%` }} />
            </div>
            <p role="status" className="text-[13px] text-ink-soft">
              {solving ? copy.quiz.solvingProgress(Math.round(totalMs / 1000)) : copy.quiz.stillThinking}
            </p>
          </>
        )}
      </div>

      {/* 오른쪽 아래: 푸는 학생 */}
      <div className="absolute top-[500px] left-[697px] h-[232px] w-[303px] overflow-hidden rounded-[24px] border-2 border-wood-light bg-cream shadow-[0px_10px_20px_0px_#4a332633]">
        <div aria-hidden className="absolute inset-x-0 top-[150px] bottom-0 bg-wood-light" />
      </div>
      <StudentWorld feet={PANEL_SEAT} scale={PANEL_SCALE} action={doneThinking ? "sit-idle" : "sit-write"} />
      <p className="absolute right-[44px] bottom-[56px] w-[263px] rounded-full bg-sky px-4 py-2.5 text-[14px] text-ink">
        {copy.quiz.solving}
      </p>
    </>
  );
}
