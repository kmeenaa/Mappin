"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import type { FinishSessionResult, LessonPublic } from "@/lib/types";
import { dueDateLabel, dueDateText } from "@/lib/rules/dueDateLabel";
import { splitLessonTitle } from "@/lib/rules/lessonTitle";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Stage } from "@/components/ui/Stage";
import { StageBackdrop } from "@/components/ui/StageBackdrop";
import { StudentWave } from "@/components/world/StudentWave";
import { playSfx } from "@/lib/sound/sfx";

// C6. 수업 마무리 (docs/screens.md C6, Figma 7:272)
export default function SessionDonePage({ params }: { params: Promise<{ id: string }> }) {
  const { id: sessionId } = use(params);
  const router = useRouter();
  const [result, setResult] = useState<FinishSessionResult | null>(null);
  const [lesson, setLesson] = useState<LessonPublic | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [r, lessons] = await Promise.all([api.finishSession(sessionId), api.getLessons()]);
      if (cancelled) return;
      setResult(r);
      setLesson(lessons.find((l) => l.id === r.session.lessonId) ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  // 새싹이 돋아난 순간
  const finished = result !== null;
  useEffect(() => {
    if (finished) playSfx("grow");
  }, [finished]);

  if (!result) {
    return (
      <Stage>
        <StageBackdrop variant="pattern" />
      </Stage>
    );
  }

  const { order, name } = splitLessonTitle(lesson?.title ?? "");
  const needsCheck = Boolean(result.basicQuiz && result.basicQuiz.status !== "done");

  return (
    <Stage>
      <StageBackdrop variant="pattern" />
      <main className="absolute top-[72px] left-[212px] flex h-[570px] w-[600px] flex-col items-center rounded-[28px] border-2 border-wood-light bg-paper pt-[34px] shadow-[0px_14px_28px_0px_#4a332642]">
        <div className="relative h-[150px] w-[150px]">
          <StudentWave size={{ width: 150, height: 150 }} fallback={null} />
        </div>
        <h1 className="mt-2 font-display text-[40px] leading-tight text-ink">{copy.sessionDone.title}</h1>

        <div className="mt-3 flex items-center gap-4">
          {order ? (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-wood-dark bg-leaf font-display text-[16px] leading-none text-ink">
              {order}
            </span>
          ) : null}
          <p className="text-[18px] text-ink">{name ? copy.sessionDone.sprouted(order, name) : ""}</p>
        </div>

        <p className="mt-5 rounded-full bg-sky px-4 py-2 text-[14px] text-ink">
          {copy.sessionDone.showOff(dueDateLabel(result.quiz.dueDate))}
        </p>
        <p className="mt-4 rounded-full bg-point px-3 py-1 text-[12px] text-ink">
          {copy.sessionDone.nextQuiz(dueDateText(result.quiz.dueDate))}
        </p>

        <div className="mt-5 flex gap-3">
          {needsCheck ? (
            <Button onClick={() => router.push(`/session/${sessionId}/check`)}>{copy.sessionDone.goCheck}</Button>
          ) : null}
          <Button variant={needsCheck ? "secondary" : "primary"} onClick={() => router.push("/home")}>
            <Icon name="house" className="mr-2" />
            {copy.sessionDone.goOn}
          </Button>
        </div>
      </main>
    </Stage>
  );
}
