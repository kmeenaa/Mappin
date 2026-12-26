"use client";

import { use, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import type { LessonPublic, Quiz } from "@/lib/types";
import { useQuizStore } from "@/stores/quizStore";
import { routeForQuiz } from "@/lib/rules/quizRoutes";
import { dueDateShort } from "@/lib/rules/dueDateLabel";
import { splitLessonTitle } from "@/lib/rules/lessonTitle";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Stage } from "@/components/ui/Stage";
import { StageBackdrop } from "@/components/ui/StageBackdrop";
import { StudentWave } from "@/components/world/StudentWave";
import { playSfx } from "@/lib/sound/sfx";

// D5. 쪽지시험 마무리 (docs/screens.md D5, Figma 8:255). 점수나 등수는 쓰지 않는다.
export default function QuizDonePage({ params }: { params: Promise<{ id: string }> }) {
  const { id: quizId } = use(params);
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [lesson, setLesson] = useState<LessonPublic | null>(null);
  const [nextQuiz, setNextQuiz] = useState<Quiz | null>(null);
  const [todayLessonId, setTodayLessonId] = useState<string | null>(null);
  const [childId, setChildId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const finishedRef = useRef(false);

  const quiz = useQuizStore((state) => state.quiz);
  const hydrate = useQuizStore((state) => state.hydrate);

  // 들어오면 통과로 저장한다. 새로고침해도 한 번만 저장되고(서버가 이미 끝난 시험은 그대로 돌려준다) 꽃이 두 번 자라지 않는다.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await api.getQuiz(quizId);
      if (cancelled) return;
      if (loaded.status === "scheduled") {
        router.replace(routeForQuiz(loaded));
        return;
      }
      let finished: Quiz & { nextQuiz?: Quiz } = loaded;
      if (loaded.status !== "done" && !finishedRef.current) {
        finishedRef.current = true;
        finished = await api.finishQuiz(quizId);
      }
      const [lessons, currentChildId] = await Promise.all([api.getLessons(), api.getCurrentChildId()]);
      const task = currentChildId ? await api.getHomeTask(currentChildId) : null;
      if (cancelled) return;
      hydrate(finished);
      setNextQuiz(finished.nextQuiz ?? null);
      setLesson(lessons.find((l) => l.id === loaded.lessonId) ?? null);
      setChildId(currentChildId);
      setTodayLessonId(task?.kind === "lesson" ? task.lessonId : null);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [quizId, hydrate, router]);

  async function handleGoToLesson() {
    if (!childId || !todayLessonId || starting) return;
    setStarting(true);
    const session = await api.createSession({ childId, lessonId: todayLessonId });
    router.push(`/session/${session.id}/keywords`);
  }

  // 나무가 한 단계 자란 순간
  const grown = ready && quiz !== null;
  useEffect(() => {
    if (grown) playSfx("grow");
  }, [grown]);

  if (!ready || !quiz) {
    return (
      <Stage>
        <StageBackdrop variant="pattern" />
      </Stage>
    );
  }

  const { order, name } = splitLessonTitle(lesson?.title ?? "");
  const stage = copy.quiz.done.stageLabels[Math.min(quiz.roundNo, 3) - 1];
  const fixedItems = quiz.items.filter((item) => item.attemptNo > 0 && item.result?.state === "correct");
  const stillItems = quiz.items.filter((item) => item.result && item.result.state !== "correct");

  return (
    <Stage>
      <StageBackdrop variant="pattern" />
      <main className="absolute top-[61px] left-[212px] flex h-[596px] w-[600px] flex-col items-center rounded-[28px] border-2 border-wood-light bg-paper pt-[34px] shadow-[0px_14px_28px_0px_#4a332642]">
        <div className="relative h-[150px] w-[150px]">
          <StudentWave size={{ width: 150, height: 150 }} fallback={null} />
        </div>
        <h1 className="mt-2 font-display text-[40px] leading-tight text-ink">{copy.quiz.done.title}</h1>

        <div className="mt-3 flex items-center gap-4">
          {order ? (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-wood-dark bg-point font-display text-[16px] leading-none text-ink">
              {order}
            </span>
          ) : null}
          <p className="text-[18px] text-ink">{name ? copy.quiz.done.grew(order, name, stage) : ""}</p>
        </div>

        {fixedItems.length > 0 || stillItems.length > 0 ? (
          <div className="mt-4 flex w-[520px] flex-col gap-1.5 rounded-[14px] bg-cream px-4 py-3 text-[14px] text-ink">
            {fixedItems.length > 0 ? <p>{copy.quiz.done.fixedCount(fixedItems.length)}</p> : null}
            {stillItems.length > 0 ? (
              <div>
                <p className="text-ink-soft">{copy.quiz.done.stillToReview}</p>
                <ul className="list-inside list-disc text-[13px] text-ink-soft">
                  {stillItems.map((item) => (
                    <li key={item.itemId}>{item.prompt}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="mt-4 text-[14px] text-ink-soft">{copy.quiz.done.closing}</p>
        )}

        {nextQuiz ? (
          <p className="mt-4 rounded-full bg-point px-3 py-1 text-[12px] text-ink">
            {copy.quiz.done.nextQuiz(dueDateShort(nextQuiz.dueDate), nextQuiz.roundNo)}
          </p>
        ) : null}

        <div className="mt-5 flex gap-3">
          <Button variant="secondary" onClick={() => router.push("/home")}>
            <Icon name="house" className="mr-2" />
            {copy.quiz.done.goOn}
          </Button>
          {todayLessonId ? (
            <Button disabled={starting} onClick={handleGoToLesson}>
              {copy.quiz.done.goLesson}
            </Button>
          ) : null}
        </div>
      </main>
    </Stage>
  );
}
