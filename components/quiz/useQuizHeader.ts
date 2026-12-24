"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import type { Quiz } from "@/lib/types";
import { splitLessonTitle } from "@/lib/rules/lessonTitle";

// 시험지 윗부분에 쓰는 제목("쪽지시험 · 2차시 소화 · 1회차")과 아이 이름.
// 차시 이름은 차시 데이터에서, 이름은 처음에 정한 별명에서 가져온다.
export function useQuizHeader(quiz: Quiz | null): { title: string; name: string } {
  const [lessonTitle, setLessonTitle] = useState("");
  const [name, setName] = useState("");

  useEffect(() => {
    if (!quiz) return;
    let cancelled = false;
    (async () => {
      const [lessons, childId] = await Promise.all([api.getLessons(), api.getCurrentChildId()]);
      const children = childId ? await api.getChildren() : [];
      if (cancelled) return;
      setLessonTitle(lessons.find((l) => l.id === quiz.lessonId)?.title ?? "");
      setName(children.find((c) => c.id === childId)?.nickname ?? "");
    })();
    return () => {
      cancelled = true;
    };
  }, [quiz]);

  const { order, name: lessonName } = splitLessonTitle(lessonTitle);
  return {
    title: quiz ? copy.quiz.sheetTitle(order, lessonName, copy.quiz.roundLabel(quiz.roundNo)) : "",
    name,
  };
}
