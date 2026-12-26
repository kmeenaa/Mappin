"use client";

import { use, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useQuizStore } from "@/stores/quizStore";
import { QuizShell } from "@/components/quiz/QuizShell";
import { SolveScene } from "@/components/quiz/SolveScene";
import { useQuizHeader } from "@/components/quiz/useQuizHeader";

const FULL_SOLVE_MS = 10_000;
const RETRY_SOLVE_MS = 3_000;

// D2. 문제 풀기 (docs/screens.md D2, Figma 8:106)
export default function QuizSolvePage({ params }: { params: Promise<{ id: string }> }) {
  const { id: quizId } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const retryItemId = searchParams.get("item");

  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const requestedRef = useRef<number | null>(null);

  const quiz = useQuizStore((state) => state.quiz);
  const hydrate = useQuizStore((state) => state.hydrate);
  const start = useQuizStore((state) => state.start);
  const header = useQuizHeader(quiz);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await api.getQuiz(quizId);
      if (cancelled) return;
      hydrate(loaded);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [quizId, hydrate]);

  // 시작을 한 번만 부르고(다시 해보기를 누르면 한 번 더), 푸는 장면의 시계를 켠다.
  useEffect(() => {
    if (!ready || requestedRef.current === attempt) return;
    requestedRef.current = attempt;
    (async () => {
      try {
        await start();
      } catch {
        setFailed(true);
        return;
      }
      setFailed(false);
      setStartedAt(Date.now());
    })();
  }, [ready, attempt, start]);

  if (!ready || !quiz) return null;

  return (
    <QuizShell currentStep={1} onExit={() => router.push("/home")}>
      <SolveScene
        quiz={quiz}
        title={header.title}
        name={header.name}
        totalMs={retryItemId ? RETRY_SOLVE_MS : FULL_SOLVE_MS}
        startedAt={startedAt}
        retryItemId={retryItemId}
        failed={failed}
        onRetry={() => setAttempt((n) => n + 1)}
        onGrade={() => router.push(`/quiz/${quizId}/grade`)}
      />
    </QuizShell>
  );
}
