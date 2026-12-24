"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Icon } from "@/components/ui/Icon";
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
      <div className="flex h-dvh items-center justify-center text-ink-soft">
        <p>불러오는 중</p>
      </div>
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

  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-6 bg-sky/20 p-6 text-center">
      {/* 상단 단계 알약 */}
      <div className="absolute left-0 right-0 top-0 z-10 flex items-center justify-between px-4 py-3">
        <button
          type="button"
          onClick={() => router.push("/home")}
          className="rounded-full border border-wood-light bg-paper/90 px-4 py-2 text-sm text-ink shadow-sm backdrop-blur"
        >
          <Icon name="arrow-left" className="mr-1" />
          {copy.sessionShell.exit}
        </button>
        <ol className="flex items-center gap-1 rounded-full bg-paper/80 px-2 py-1 shadow-sm backdrop-blur">
          {["시험 중", "채점 결과", "다시 설명", "마무리"].map((label, i) => (
            <li
              key={label}
              className={`rounded-full px-3 py-1 text-sm ${i === 0 ? "bg-board font-medium text-chalk" : "text-ink-soft/50"}`}
            >
              {label}
            </li>
          ))}
        </ol>
        <span />
      </div>

      {/* 시험지 표지 */}
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-cream bg-paper p-8 shadow-lg">
        <p className="text-sm text-ink-soft">
          쪽지시험 · {lesson?.title ?? ""} · {copy.quiz.roundLabel(quiz.roundNo)}
        </p>

        {/* 학생 placeholder */}
        <div className="flex h-32 w-24 items-center justify-center rounded-2xl bg-wood-light/60 shadow-inner">
          <span className="text-4xl" aria-hidden>🐻</span>
        </div>

        <p className="text-lg text-ink">시험 준비 완료!</p>

        {isOverdue ? (
          <div className="flex flex-col items-center gap-3 rounded-xl bg-cream/60 p-4">
            <p className="text-ink">{copy.quiz.missedBanner}</p>
            <div className="flex gap-2">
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
          <Button onClick={handleStart}>{copy.quiz.start}</Button>
        )}
      </div>
    </div>
  );
}
