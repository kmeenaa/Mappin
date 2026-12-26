"use client";

import { use, useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { useQuizStore } from "@/stores/quizStore";
import { nextReteachItem, routeForQuiz } from "@/lib/rules/quizRoutes";
import { QuizShell } from "@/components/quiz/QuizShell";
import { GradeScene } from "@/components/quiz/GradeScene";
import { useQuizHeader } from "@/components/quiz/useQuizHeader";

// D3. 채점 결과 (docs/screens.md D3, Figma 8:152). 한 문제씩 빨간펜으로 O와 X를 긋는다. 점수는 쓰지 않는다.
export default function QuizGradePage({ params }: { params: Promise<{ id: string }> }) {
  const { id: quizId } = use(params);
  const router = useRouter();

  const quiz = useQuizStore((state) => state.quiz);
  const hydrate = useQuizStore((state) => state.hydrate);
  const header = useQuizHeader(quiz);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await api.getQuiz(quizId);
      if (cancelled) return;
      hydrate(loaded);
      if (loaded.status !== "in_progress") {
        router.replace(routeForQuiz(loaded));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [quizId, hydrate, router]);

  if (!quiz) return null;

  const reteachItem = nextReteachItem(quiz);

  function handleNext() {
    if (reteachItem) {
      router.push(`/quiz/${quizId}/reteach?item=${reteachItem.itemId}`);
    } else if (quiz!.followup) {
      router.push(`/quiz/${quizId}/reteach?mode=askback`);
    } else {
      router.push(`/quiz/${quizId}/done`);
    }
  }

  return (
    <QuizShell currentStep={2} onExit={() => router.push("/home")}>
      <GradeScene
        quiz={quiz}
        title={header.title}
        name={header.name}
        action={{ label: reteachItem ? copy.quiz.goReteach : copy.quiz.next, onClick: handleNext }}
      />
    </QuizShell>
  );
}
