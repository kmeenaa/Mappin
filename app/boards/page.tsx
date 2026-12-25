"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Icon } from "@/components/ui/Icon";
import type { TreeStage, LessonPublic, Quiz, Session } from "@/lib/types";
import { isBoardLocked } from "@/lib/rules/boardAccess";
import { lessonShortTitle } from "@/lib/rules/planView";
import { Stage } from "@/components/ui/Stage";
import { StageBackdrop } from "@/components/ui/StageBackdrop";
import { BackPill } from "@/components/ui/BackPill";
import { TitlePill } from "@/components/ui/TitlePill";
import { MiniBoard } from "@/components/ui/MiniBoard";
import { Button } from "@/components/ui/Button";

// B3. 지난 판서 (docs/screens.md B3, Figma 33:716). 펼친 노트 한 장에 판서 4개씩 보인다.
const PER_SPREAD = 4;
const SLOTS = [
  { left: 28, top: 72 },
  { left: 28, top: 322 },
  { left: 512, top: 72 },
  { left: 512, top: 322 },
];

function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${`${date.getMonth() + 1}`.padStart(2, "0")}-${`${date.getDate()}`.padStart(2, "0")}`;
}

function editedLabel(finishedAt: string | null): string {
  if (!finishedAt) return "";
  const day = finishedAt.slice(0, 10);
  if (day === toIsoDate(new Date())) return copy.boards.today;
  const [, month, date] = day.split("-").map(Number);
  return `${month}월 ${date}일`;
}

export default function BoardsPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [lessons, setLessons] = useState<LessonPublic[]>([]);
  const [blooms, setBlooms] = useState<Record<string, TreeStage>>({});
  const [page, setPage] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const id = await api.getCurrentChildId();
      if (!id) {
        router.replace("/profiles");
        return;
      }
      const [sessionList, quizList, lessonList, units] = await Promise.all([
        api.getSessionsForChild(id),
        api.getQuizzesForChild(id),
        api.getLessons(),
        api.getUnits(),
      ]);
      const maps = await Promise.all(units.filter((u) => u.ready).map((u) => api.getUnitMap(id, u.id)));
      if (cancelled) return;
      const bloomByLesson: Record<string, TreeStage> = {};
      maps.forEach((map) => map.nodes.forEach((node) => (bloomByLesson[node.lessonId] = node.tree)));
      setSessions(sessionList.filter((s) => s.finishedAt !== null));
      setQuizzes(quizList);
      setLessons(lessonList);
      setBlooms(bloomByLesson);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const unitTitles = useMemo(() => Array.from(new Set(lessons.map((l) => l.unitTitle))), [lessons]);

  if (!sessions) return null;

  const pageCount = Math.max(1, Math.ceil(sessions.length / PER_SPREAD));
  const visible = sessions.slice(page * PER_SPREAD, (page + 1) * PER_SPREAD);

  return (
    <Stage>
      <StageBackdrop variant="flowers" />
      <BackPill label={copy.boards.back} onClick={() => router.push("/home")} />
      <TitlePill>{copy.boards.title}</TitlePill>

      <div className="absolute top-20 left-6 h-[600px] w-[976px] rounded-[40px] bg-leaf-dark shadow-[0px_16px_32px_0px_#4a33264d]" />
      <section className="absolute top-[88px] left-9 h-[584px] w-[952px] overflow-clip rounded-[30px] bg-paper">
        <div className="absolute top-0 left-[468px] h-[584px] w-4 bg-cream" />
        <div className="absolute top-4 left-[475px] h-[552px] w-0.5 border-2 border-dashed border-wood-light" />

        <div className="absolute top-6 left-7 flex gap-2">
          {unitTitles.map((title) => (
            <span key={title} className="rounded-full bg-leaf-dark px-2.5 py-[3px] text-[13px] text-paper">
              {title}
            </span>
          ))}
        </div>

        {sessions.length === 0 ? <p className="absolute top-40 left-28 text-lg text-ink-soft">{copy.boards.empty}</p> : null}

        {visible.map((session, index) => {
          const lesson = lessons.find((l) => l.id === session.lessonId);
          const locked = isBoardLocked(session.id, quizzes);
          const bloom = blooms[session.lessonId] ?? "none";
          const slot = SLOTS[index];
          const title = lessonShortTitle(lesson?.title ?? "");
          return (
            <div key={session.id} className="absolute flex flex-col gap-1.5" style={slot}>
              <button
                type="button"
                disabled={locked}
                aria-label={locked ? `${title} ${copy.boards.locked}` : title}
                onClick={() => router.push(`/boards/${session.id}`)}
                className="relative h-[150px] w-[248px] rounded-[18px] bg-wood text-left disabled:cursor-default"
              >
                <div className="absolute top-2 left-2 h-[124px] w-[232px] overflow-hidden rounded-xl bg-board">
                  {locked ? (
                    <div className="flex h-full w-full flex-col items-center gap-3 bg-cream pt-5">
                      <Icon name="lock" className="text-3xl text-ink-soft" />
                      <span className="text-xs text-ink-soft">{copy.boards.locked}</span>
                    </div>
                  ) : (
                    <MiniBoard board={session.board} />
                  )}
                </div>
                <div className="absolute top-[136px] left-6 h-2 w-[200px] rounded bg-wood-dark" />
              </button>
              <div className="flex items-center gap-2">
                <p className="font-display text-lg text-ink">{title}</p>
                <span className={`rounded-full px-2.5 py-[3px] text-[11px] text-ink ${locked ? "bg-sun" : bloom === "none" ? "bg-meadow" : "bg-chalk-pink"}`}>
                  {locked ? copy.boards.lockedChip : copy.boards.treeChip[bloom]}
                </span>
              </div>
              <p className="text-xs text-ink-soft">{copy.boards.lastEdited(editedLabel(session.finishedAt))}</p>
            </div>
          );
        })}

        {pageCount > 1 ? (
          <div className="absolute right-6 bottom-4 left-[512px] flex items-center justify-end gap-3">
            <Button variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>
              ◀
            </Button>
            <span className="text-sm text-ink-soft">
              {page + 1} / {pageCount}
            </span>
            <Button variant="secondary" disabled={page >= pageCount - 1} onClick={() => setPage(page + 1)}>
              ▶
            </Button>
          </div>
        ) : null}
      </section>
    </Stage>
  );
}
