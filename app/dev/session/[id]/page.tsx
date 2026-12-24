"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { devGetQuizzesForSession, devGetSession, devToday, type DevQuizView } from "@/lib/api/dev";
import { routeForQuiz } from "@/lib/rules/quizRoutes";
import type { LessonPublic, Session } from "@/lib/types";

export default function DevSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: sessionId } = use(params);
  const [session, setSession] = useState<Session | null>(null);
  const [lesson, setLesson] = useState<LessonPublic | null>(null);
  const [quizViews, setQuizViews] = useState<DevQuizView[]>([]);
  const [today, setToday] = useState("");

  async function reload() {
    const loadedSession = devGetSession(sessionId);
    setSession(loadedSession);
    setQuizViews(devGetQuizzesForSession(sessionId));
    setToday(devToday());
    const lessons = await api.getLessons();
    setLesson(lessons.find((l) => l.id === loadedSession.lessonId) ?? null);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loadedSession = devGetSession(sessionId);
      if (cancelled) return;
      setSession(loadedSession);
      setQuizViews(devGetQuizzesForSession(sessionId));
      setToday(devToday());
      const lessons = await api.getLessons();
      if (cancelled) return;
      setLesson(lessons.find((l) => l.id === loadedSession.lessonId) ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  async function handleSkipDays(days: number) {
    await api.devSkipDays(days);
    await reload();
  }

  async function handleCopy(view: DevQuizView) {
    await navigator.clipboard.writeText(JSON.stringify(view, null, 2));
  }

  if (!session) {
    return <p className="p-4 text-ink-soft">불러오는 중</p>;
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-4 font-mono text-sm">
      <h1 className="font-display text-2xl text-ink">T1 팀용 보기 — {lesson?.title ?? session.lessonId}</h1>
      <p>수업 id: {session.id} / 아이 id: {session.childId} / 수업 단계: {session.step}</p>
      <p>오늘(mock): {today}</p>

      <div className="flex gap-2">
        <span>날짜 넘기기:</span>
        {[1, 7, 30].map((days) => (
          <button
            key={days}
            type="button"
            onClick={() => handleSkipDays(days)}
            className="min-h-8 rounded border border-wood-light px-2"
          >
            +{days}일
          </button>
        ))}
      </div>

      <section>
        <h2 className="font-semibold text-ink">단계별 걸린 시간 (수업)</h2>
        <ul>
          {session.stepTimes.map((st, i) => (
            <li key={i}>
              {st.step}: {st.startedAt} ~ {st.endedAt ?? "(진행 중)"}
            </li>
          ))}
        </ul>
      </section>

      {quizViews.map((view) => (
        <section key={view.quiz.id} className="rounded-xl border border-cream p-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-ink">
              {view.quiz.roundNo}회차 ({view.quiz.kind}) — 상태: {view.quiz.status}
            </h2>
            <div className="flex gap-2">
              <Link href={`/quiz/${view.quiz.id}`} className="underline">
                D1로
              </Link>
              <Link href={routeForQuiz(view.quiz)} className="underline">
                지금 단계로
              </Link>
              <button type="button" onClick={() => handleCopy(view)} className="underline">
                복사하기
              </button>
            </div>
          </div>
          <p>기한: {view.quiz.dueDate} / followup: {view.quiz.followup ?? "null"}</p>

          <table className="mt-2 w-full text-left">
            <thead>
              <tr>
                <th>문항</th>
                <th>상태</th>
                <th>재시도 성공</th>
                <th>정답</th>
                <th>학생 답</th>
                <th>결과</th>
                <th>힌트</th>
              </tr>
            </thead>
            <tbody>
              {view.items.map((item) => {
                const quizItem = view.quiz.items.find((qi) => qi.itemId === item.itemId);
                return (
                  <tr key={item.itemId}>
                    <td>{item.prompt}</td>
                    <td>{item.state}</td>
                    <td>{item.retrySucceedsAtTry ?? "실패 고정"}</td>
                    <td>{item.correctAnswer}</td>
                    <td>{quizItem ? quizItem.aiAnswer || "모름" : "-"}</td>
                    <td>{quizItem?.result ? quizItem.result.state : "대기"}</td>
                    <td>{quizItem ? `${quizItem.hints.length}/${quizItem.hintSteps}` : "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
