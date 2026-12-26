"use client";

import { use, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { useQuizStore } from "@/stores/quizStore";
import { routeForQuiz } from "@/lib/rules/quizRoutes";
import { Button } from "@/components/ui/Button";
import { QuizShell } from "@/components/quiz/QuizShell";
import { QuizSheet, type SheetItemView } from "@/components/quiz/QuizSheet";
import { playSfx } from "@/lib/sound/sfx";
import { useQuizHeader } from "@/components/quiz/useQuizHeader";
import { isCorrectButConfused, isMarkedCorrect } from "@/lib/rules/quizMarks";
import { aiStudent } from "@/content/aiStudent";

const REVEAL_MS = 800;

// D3. 채점 결과 (docs/screens.md D3, Figma 8:152). 한 문제씩 빨간펜으로 O와 X를 긋는다. 점수는 쓰지 않는다.
export default function QuizGradePage({ params }: { params: Promise<{ id: string }> }) {
  const { id: quizId } = use(params);
  const router = useRouter();
  const [revealedCount, setRevealedCount] = useState(0);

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

  useEffect(() => {
    if (!quiz) return;
    if (revealedCount >= quiz.items.length) return;
    const timer = setTimeout(() => setRevealedCount((c) => c + 1), REVEAL_MS);
    return () => clearTimeout(timer);
  }, [quiz, revealedCount]);

  // 한 문제를 채점할 때마다 도장 소리와 맞았어요/틀렸어요 소리를 낸다
  useEffect(() => {
    if (!quiz || revealedCount === 0) return;
    const item = quiz.items[revealedCount - 1];
    if (!item) return;
    playSfx("stamp");
    const timer = setTimeout(() => playSfx(isMarkedCorrect(item.result) ? "correct" : "wrong"), 140);
    return () => clearTimeout(timer);
  }, [quiz, revealedCount]);

  const items: SheetItemView[] = useMemo(() => {
    if (!quiz) return [];
    return quiz.items.map((item, index) => {
      const revealed = index < revealedCount;
      const correct = isMarkedCorrect(item.result);
      // 맞게 골랐지만 이유를 몰라 헷갈리는 문제는 O로 긋고, 학생이 이유를 말한다
      const line = isCorrectButConfused(item.result) ? aiStudent.reveal.confused : item.result?.aiLine;
      return {
        item,
        state: "shown" as const,
        mark: revealed ? (correct ? ("O" as const) : ("X" as const)) : null,
        bubble: revealed && line && (!correct || isCorrectButConfused(item.result)) ? copy.quiz.studentSays(line) : undefined,
      };
    });
  }, [quiz, revealedCount]);

  if (!quiz) return null;

  const wrongItems = quiz.items.filter((item) => item.result && item.result.state !== "correct");
  const allRevealed = revealedCount >= quiz.items.length;

  function handleNext() {
    if (wrongItems.length > 0) {
      router.push(`/quiz/${quizId}/reteach?item=${wrongItems[0].itemId}`);
    } else if (quiz!.followup) {
      router.push(`/quiz/${quizId}/reteach?mode=askback`);
    } else {
      router.push(`/quiz/${quizId}/done`);
    }
  }

  return (
    <QuizShell currentStep={2} onExit={() => router.push("/home")}>
      <QuizSheet title={header.title} name={header.name} items={items} />

      <p
        role="status"
        className="absolute top-[690px] left-[76px] rounded-full bg-point px-3 py-1 text-[12px] text-ink"
      >
        {wrongItems.length > 0 ? copy.quiz.gradingNotice : copy.quiz.gradingArrived}
      </p>

      {allRevealed ? (
        <div className="absolute top-[688px] left-[815px]">
          <Button onClick={handleNext}>{wrongItems.length > 0 ? copy.quiz.goReteach : copy.quiz.next}</Button>
        </div>
      ) : null}
    </QuizShell>
  );
}
