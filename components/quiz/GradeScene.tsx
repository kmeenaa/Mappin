"use client";

import { useEffect, useMemo, useState } from "react";
import { aiStudent } from "@/content/aiStudent";
import { copy } from "@/content/copy";
import type { Quiz } from "@/lib/types";
import { nextReteachItem } from "@/lib/rules/quizRoutes";
import { isCorrectButConfused, isMarkedCorrect } from "@/lib/rules/quizMarks";
import { Button } from "@/components/ui/Button";
import { QuizSheet, type SheetItemView } from "@/components/quiz/QuizSheet";
import { playSfx } from "@/lib/sound/sfx";

const REVEAL_MS = 800;

type GradeSceneProps = {
  quiz: Quiz;
  title: string;
  name: string;
  /** 결과를 모두 공개한 뒤 나오는 버튼 */
  action: { label: string; onClick: () => void; disabled?: boolean };
};

// 한 문제씩 빨간펜으로 O와 X를 긋는 장면. 점수는 쓰지 않는다. 쪽지시험(D3)과 확인 문제(C5)가 함께 쓴다.
export function GradeScene({ quiz, title, name, action }: GradeSceneProps) {
  const [revealedCount, setRevealedCount] = useState(0);

  useEffect(() => {
    if (revealedCount >= quiz.items.length) return;
    const timer = setTimeout(() => setRevealedCount((c) => c + 1), REVEAL_MS);
    return () => clearTimeout(timer);
  }, [quiz, revealedCount]);

  // 한 문제를 채점할 때마다 도장 소리와 맞았어요/틀렸어요 소리를 낸다
  useEffect(() => {
    if (revealedCount === 0) return;
    const item = quiz.items[revealedCount - 1];
    if (!item) return;
    playSfx("stamp");
    const timer = setTimeout(() => playSfx(isMarkedCorrect(item.result) ? "correct" : "wrong"), 140);
    return () => clearTimeout(timer);
  }, [quiz, revealedCount]);

  const items: SheetItemView[] = useMemo(
    () =>
      quiz.items.map((item, index) => {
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
      }),
    [quiz, revealedCount],
  );

  return (
    <>
      <QuizSheet title={title} name={name} items={items} />

      <p
        role="status"
        className="absolute top-[690px] left-[76px] rounded-full bg-point px-3 py-1 text-[12px] text-ink"
      >
        {nextReteachItem(quiz) ? copy.quiz.gradingNotice : copy.quiz.gradingArrived}
      </p>

      {revealedCount >= quiz.items.length ? (
        <div className="absolute top-[688px] left-[815px]">
          <Button onClick={action.onClick} disabled={action.disabled}>
            {action.label}
          </Button>
        </div>
      ) : null}
    </>
  );
}
