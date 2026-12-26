"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Stage } from "@/components/ui/Stage";
import { StageBackdrop } from "@/components/ui/StageBackdrop";
import { QuizShell } from "@/components/quiz/QuizShell";
import { StudentWave } from "@/components/world/StudentWave";
import { splitLessonTitle } from "@/lib/rules/lessonTitle";
import type { LessonPublic } from "@/lib/types";
import { useQuizStore } from "@/stores/quizStore";
import { routeForQuiz } from "@/lib/rules/quizRoutes";
import { Button } from "@/components/ui/Button";

export default function QuizStartPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: quizId } = use(params);
  const router = useRouter();
  const [lesson, setLesson] = useState<LessonPublic | null>(null);

  const quiz = useQuizStore((state) => state.quiz);
  const hydrate = useQuizStore((state) => state.hydrate);
  const start = useQuizStore((state) => state.start);
  const skip = useQuizStore((state) => state.skip);
  const postpone = useQuizStore((state) => state.postpone);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await api.getQuiz(quizId);
      if (cancelled) return;
      hydrate(loaded);
      if (loaded.status !== "scheduled") {
        router.replace(routeForQuiz(loaded));
        return;
      }
      const [session, lessons] = await Promise.all([
        api.getSession(loaded.sessionId),
        api.getLessons(),
      ]);
      if (cancelled) return;
      setLesson(lessons.find((l) => l.id === session.lessonId) ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [quizId, hydrate, router]);

  if (!quiz || quiz.status !== "scheduled") {
    return (
      <Stage>
        <StageBackdrop variant="pattern" />
      </Stage>
    );
  }

  async function handleStart() {
    await start();
    router.push(`/quiz/${quizId}/solve`);
  }

  async function handlePostpone() {
    await postpone();
    router.push("/home");
  }

  async function handleSkip() {
    await skip();
    router.push("/home");
  }

  const isOverdue = quiz.dueDate < new Date().toISOString().slice(0, 10);
  const { order, name } = splitLessonTitle(lesson?.title ?? "");

  return (
    <QuizShell currentStep={0} onExit={() => router.push("/home")}>
      {/* 시험지 표지 */}
      <main className="absolute top-[88px] left-[162px] flex h-[600px] w-[700px] flex-col items-center justify-center rounded-[28px] border-2 border-wood-light bg-paper pb-4 shadow-[0px_14px_28px_0px_#4a332642]">
        <p className="text-[16px] text-ink-soft">
          {lesson ? copy.quiz.sheetTitle(order, name, copy.quiz.roundLabel(quiz.roundNo)) : ""}
        </p>
        <div className="relative mt-3 h-[260px] w-[260px]">
          <StudentWave size={{ width: 260, height: 260 }} fallback={null} />
        </div>
        <h1 className="mt-2 font-display text-[36px] leading-tight text-ink">{copy.quiz.ready}</h1>

        {isOverdue ? (
          <div className="mt-6 flex flex-col items-center gap-4 rounded-[18px] bg-cream px-8 py-5">
            <p className="text-[18px] text-ink">{copy.quiz.missedBanner}</p>
            <div className="flex gap-3">
              <Button onClick={handleStart}>{copy.quiz.solveNow}</Button>
              <Button variant="secondary" onClick={handlePostpone}>
                {copy.quiz.postpone}
              </Button>
              <Button variant="secondary" onClick={handleSkip}>
                {copy.quiz.skip}
              </Button>
            </div>
          </div>
        ) : (
          <Button className="mt-8" onClick={handleStart}>
            {copy.quiz.start}
          </Button>
        )}
      </main>
    </QuizShell>
  );
}
