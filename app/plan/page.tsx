"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Icon } from "@/components/ui/Icon";
import type {
  TreeStage,
  LessonPublic,
  Quiz,
  Session,
  WeekPlan,
} from "@/lib/types";
import { datesForWeek, weekdayLabel } from "@/lib/rules/weekDates";
import {
  lessonOrder,
  lessonShortTitle,
  overdueQuizzes,
  quizzesInWeek,
  weekRangeLabel,
} from "@/lib/rules/planView";
import { Stage } from "@/components/ui/Stage";
import { StageBackdrop } from "@/components/ui/StageBackdrop";
import { BackPill } from "@/components/ui/BackPill";
import { TitlePill } from "@/components/ui/TitlePill";
import { Button } from "@/components/ui/Button";

// B4. 학습계획표 / B4-1. 계획 짜기 (docs/screens.md B4, Figma 5:131, 13:329).
// 요일 칸에는 자동 쪽지시험과 아이가 놓은 수업/쉬는 날이 함께 보인다.

type Payload =
  | { kind: "lesson"; lessonId: string }
  | { kind: "rest" }
  | { kind: "quiz"; quizId: string };
type ChipSpec = {
  key: string;
  label: string;
  payload: Payload;
  className: string;
};
type DragState = { spec: ChipSpec; x: number; y: number; moved: boolean };

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, "0");
  const d = `${date.getDate()}`.padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function shortDate(date: string): string {
  const [, month, day] = date.split("-").map(Number);
  return `${month}월 ${day}일`;
}

const CHIP_BASE =
  "touch-none select-none rounded-[14px] border-2 border-wood-dark px-4 py-3 font-display text-base text-ink whitespace-nowrap";

export default function PlanPage() {
  const router = useRouter();
  const [childId, setChildId] = useState<string | null>(null);
  const [lessons, setLessons] = useState<LessonPublic[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [weekPlan, setWeekPlan] = useState<WeekPlan | null>(null);
  const [blooms, setBlooms] = useState<Record<string, TreeStage>>({});
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [hoverDate, setHoverDate] = useState<string | null>(null);
  const [selected, setSelected] = useState<ChipSpec | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  const today = useMemo(() => toIsoDate(new Date()), []);

  const loadAll = useCallback(async (id: string) => {
    const [lessonList, sessionList, quizList, units] = await Promise.all([
      api.getLessons(),
      api.getSessionsForChild(id),
      api.getQuizzesForChild(id),
      api.getUnits(),
    ]);
    let plan = await api.getWeekPlan(id);
    let startEditing = false;
    if (plan === null) {
      // 이번 주 계획이 없으면 바로 계획 짜기로 들어간다 (홈 "이번 주 계획을 짜볼까요?").
      plan = await api.createWeekPlan(id);
      startEditing = true;
    }
    const maps = await Promise.all(
      units.filter((u) => u.ready).map((u) => api.getUnitMap(id, u.id)),
    );
    const bloomByLesson: Record<string, TreeStage> = {};
    maps.forEach((map) =>
      map.nodes.forEach((node) => (bloomByLesson[node.lessonId] = node.tree)),
    );
    setLessons(lessonList);
    setSessions(sessionList);
    setQuizzes(quizList);
    setWeekPlan(plan);
    setBlooms(bloomByLesson);
    if (startEditing) setEditing(true);
    setLoaded(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const id = await api.getCurrentChildId();
      if (!id) {
        router.replace("/profiles");
        return;
      }
      if (cancelled) return;
      setChildId(id);
      await loadAll(id);
    })();
    return () => {
      cancelled = true;
    };
  }, [router, loadAll]);

  useEffect(() => () => cleanupRef.current?.(), []);

  const weekDates = useMemo(
    () => (weekPlan ? datesForWeek(weekPlan.weekStart) : []),
    [weekPlan],
  );
  const lessonById = useMemo(
    () => new Map(lessons.map((l) => [l.id, l])),
    [lessons],
  );
  const lessonLabel = useCallback(
    (lessonId: string) =>
      lessonShortTitle(lessonById.get(lessonId)?.title ?? ""),
    [lessonById],
  );
  const taughtLessonIds = useMemo(
    () =>
      new Set(
        sessions.filter((s) => s.finishedAt !== null).map((s) => s.lessonId),
      ),
    [sessions],
  );

  const weekQuizzes = useMemo(
    () => quizzesInWeek(quizzes, weekDates, today),
    [quizzes, weekDates, today],
  );
  const overdue = useMemo(
    () => overdueQuizzes(quizzes, today),
    [quizzes, today],
  );
  const plannedLessons = useMemo(
    () => weekPlan?.items.filter((i) => i.kind === "lesson") ?? [],
    [weekPlan],
  );
  const placedLessonIds = useMemo(
    () => new Set(plannedLessons.map((i) => i.lessonId)),
    [plannedLessons],
  );

  const place = useCallback(
    async (spec: ChipSpec, date: string) => {
      if (!childId || busy) return;
      if (date < today) return;
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const plan = await api.setPlanDay(childId, date, spec.payload);
        setWeekPlan(plan);
        if (spec.payload.kind === "quiz")
          setQuizzes(await api.getQuizzesForChild(childId));
        setSelected(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    },
    [childId, busy, today],
  );

  async function clearDay(date: string) {
    if (!childId || busy) return;
    setBusy(true);
    setError(null);
    try {
      setWeekPlan(await api.setPlanDay(childId, date, null));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function dateAt(x: number, y: number): string | null {
    for (const el of document.elementsFromPoint(x, y)) {
      const date = (el as HTMLElement).dataset?.date;
      if (date) return date >= today ? date : null;
    }
    return null;
  }

  // 끌어서 놓기. 눌렀다 떼기만 하면 그 칩을 골라 두고, 요일을 눌러 놓을 수도 있다.
  function startDrag(event: ReactPointerEvent<HTMLElement>, spec: ChipSpec) {
    if (busy) return;
    event.preventDefault();
    cleanupRef.current?.();
    const start = { x: event.clientX, y: event.clientY };
    let moved = false;
    setDrag({ spec, x: start.x, y: start.y, moved: false });

    const onMove = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 6)
        moved = true;
      setDrag({ spec, x: ev.clientX, y: ev.clientY, moved });
      setHoverDate(dateAt(ev.clientX, ev.clientY));
    };
    const finish = (ev: PointerEvent | null) => {
      cleanup();
      setDrag(null);
      setHoverDate(null);
      if (!ev) return;
      if (moved) {
        const date = dateAt(ev.clientX, ev.clientY);
        if (date) void place(spec, date);
      } else {
        setSelected((prev) => (prev?.key === spec.key ? null : spec));
      }
    };
    const onUp = (ev: PointerEvent) => finish(ev);
    const onCancel = () => finish(null);
    function cleanup() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      cleanupRef.current = null;
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    cleanupRef.current = cleanup;
  }

  if (!loaded || !weekPlan) return null;

  const lessonChips: ChipSpec[] = lessons
    .filter((l) => !taughtLessonIds.has(l.id) && !placedLessonIds.has(l.id))
    .map((l) => ({
      key: `lesson-${l.id}`,
      label: lessonShortTitle(l.title),
      payload: { kind: "lesson", lessonId: l.id },
      className: "bg-meadow",
    }));
  const overdueChips: ChipSpec[] = overdue.map((q) => ({
    key: `quiz-${q.id}`,
    label: copy.plan.overdueChip(lessonLabel(q.lessonId), q.roundNo),
    payload: { kind: "quiz", quizId: q.id },
    className: "bg-sky",
  }));
  const restChip: ChipSpec = {
    key: "rest",
    label: copy.plan.restChip,
    payload: { kind: "rest" },
    className: "bg-paper",
  };
  const hasPendingRest = weekPlan.items.some(
    (i) => i.kind === "rest" && i.approval === "pending",
  );

  // 할 일 목록과 요일 칸에 쓰는 이번 주 일정.
  type DayEntry =
    | { type: "quiz"; quiz: Quiz }
    | { type: "lesson"; lessonId: string; done: boolean }
    | { type: "rest"; approval: "pending" | "approved" };
  const entriesByDate = new Map<string, DayEntry[]>();
  const push = (date: string, entry: DayEntry) =>
    entriesByDate.set(date, [...(entriesByDate.get(date) ?? []), entry]);
  weekQuizzes.forEach((q) => push(q.dueDate, { type: "quiz", quiz: q }));
  weekPlan.items.forEach((item) => {
    if (item.kind === "lesson")
      push(item.date, {
        type: "lesson",
        lessonId: item.lessonId,
        done: taughtLessonIds.has(item.lessonId),
      });
    if (item.kind === "rest")
      push(item.date, { type: "rest", approval: item.approval });
  });

  const todoRows = weekDates.flatMap((date) =>
    (entriesByDate.get(date) ?? []).flatMap((entry) => {
      if (entry.type === "quiz") {
        return [
          {
            key: `q-${entry.quiz.id}`,
            label: copy.plan.quizChip(
              lessonLabel(entry.quiz.lessonId),
              entry.quiz.roundNo,
            ),
            done: entry.quiz.status === "done",
          },
        ];
      }
      if (entry.type === "lesson") {
        return [
          {
            key: `l-${entry.lessonId}`,
            label: copy.plan.lessonChip(lessonLabel(entry.lessonId)),
            done: entry.done,
          },
        ];
      }
      return [];
    }),
  );

  const statusRows = lessons
    .map((lesson) => ({ lesson, order: lessonOrder(lesson.title) ?? 0 }))
    .sort((a, b) => a.order - b.order)
    .map(({ lesson }) => {
      const bloom: TreeStage = blooms[lesson.id] ?? "none";
      const lessonQuizzes = quizzes
        .filter((q) => q.lessonId === lesson.id && q.kind === "quiz")
        .sort((a, b) => a.roundNo - b.roundNo);
      const passed = [...lessonQuizzes]
        .reverse()
        .find((q) => q.status === "done");
      const next = lessonQuizzes.find((q) => q.status !== "done");
      let detail: string;
      if (passed && !next) detail = copy.plan.roundPassed(passed.roundNo);
      else if (next)
        detail =
          next.dueDate === today
            ? copy.plan.roundToday(next.roundNo)
            : copy.plan.roundOn(next.roundNo, shortDate(next.dueDate));
      else {
        const planned = plannedLessons.find((i) => i.lessonId === lesson.id);
        if (!planned) detail = copy.plan.notPlanned;
        else if (planned.date === today) detail = copy.plan.todayLesson;
        else
          detail = copy.plan.weekdayLesson(
            weekdayLabel(weekDates.indexOf(planned.date)),
          );
      }
      const passedText =
        passed && next ? `${copy.plan.roundPassed(passed.roundNo)}, ` : "";
      const bloomText =
        bloom === "none" ? "" : `${copy.plan.treeLabels[bloom]} · `;
      return {
        id: lesson.id,
        title: lessonShortTitle(lesson.title),
        bloom,
        sub: `${bloomText}${passedText}${detail}`,
      };
    });

  const dayBoxClass = (date: string, hasContent: boolean) => {
    const isToday = date === today;
    if (editing && drag?.moved && hoverDate === date)
      return "border-[3px] border-dashed border-leaf-dark";
    if (editing && !hasContent && date >= today)
      return "border-2 border-dashed border-wood-light";
    return `border-2 border-solid ${isToday ? "border-leaf-dark bg-cream" : "border-wood-light"}`;
  };

  return (
    <Stage>
      <StageBackdrop variant="flowers" />
      <BackPill label={copy.plan.back} onClick={() => router.push("/home")} />
      <TitlePill>{editing ? copy.plan.editTitle : copy.plan.title}</TitlePill>
      {editing ? (
        <span className="absolute top-[22px] left-[799px] z-20 rounded-full bg-sun px-3 py-1 text-[13px] text-ink">
          {copy.plan.recommend(plannedLessons.length)}
        </span>
      ) : null}

      <div className="absolute top-20 left-3 h-[676px] w-[1000px] rounded-[40px] bg-leaf-dark shadow-[0px_16px_32px_0px_#4a33264d]" />
      <section className="absolute top-[88px] left-6 h-[660px] w-[976px] rounded-[30px] bg-paper">
        <h2 className="absolute top-[22px] left-6 font-display text-[22px] text-ink">
          {weekRangeLabel(weekDates)}
        </h2>
        {editing ? (
          <>
            <p className="absolute top-[30px] left-[300px] text-[15px] text-ink-soft">
              {copy.plan.dragHint}
            </p>
            <div className="absolute top-3 right-6">
              <Button
                className="h-[59px] whitespace-nowrap"
                onClick={() => {
                  setSelected(null);
                  setEditing(false);
                }}
              >
                {copy.plan.done}
              </Button>
            </div>
          </>
        ) : (
          <div className="absolute top-3 left-[780px]">
            <Button
              variant="secondary"
              className="h-[59px] whitespace-nowrap"
              onClick={() => setEditing(true)}
            >
              <Icon name="calendar" className="mr-2" />
              {copy.plan.changePlan}
            </Button>
          </div>
        )}

        {weekDates.map((date, i) => {
          const entries = entriesByDate.get(date) ?? [];
          const isToday = date === today;
          const label = `${weekdayLabel(i)} ${Number(date.slice(8))}`;
          const dropping = editing && drag?.moved && hoverDate === date;
          const droppable = editing && date >= today;
          return (
            <div key={date}>
              <p
                className={`absolute top-[84px] text-base ${isToday ? "text-leaf-dark" : "text-ink"}`}
                style={{ left: 24 + i * 132 }}
              >
                {label}
                {isToday ? ` ${copy.plan.todayMark}` : ""}
              </p>
              <div
                data-date={droppable ? date : undefined}
                onClick={() => {
                  if (droppable && selected) void place(selected, date);
                }}
                className={`absolute top-[116px] flex h-[190px] w-[124px] flex-col gap-2 overflow-y-auto rounded-[14px] p-2 ${dayBoxClass(date, entries.length > 0)} ${
                  droppable && selected
                    ? "cursor-pointer ring-2 ring-leaf/60"
                    : ""
                }`}
                style={{ left: 24 + i * 132 }}
              >
                {dropping && entries.length === 0 ? (
                  <p className="m-auto text-sm text-leaf-dark">
                    {copy.plan.dropHere}
                  </p>
                ) : entries.length === 0 ? (
                  editing && date >= today ? (
                    <p className="m-auto text-sm text-ink-soft">
                      {copy.plan.empty}
                    </p>
                  ) : null
                ) : (
                  entries.map((entry, idx) => {
                    if (entry.type === "quiz") {
                      return (
                        <div
                          key={`q${entry.quiz.id}`}
                          className="flex w-full flex-col gap-1 rounded-[10px] bg-sky p-2"
                        >
                          <span className="w-fit rounded-full bg-paper px-3 py-1 text-[11px] text-ink-soft">
                            {copy.plan.auto}
                          </span>
                          <p className="w-[92px] font-display text-[14px] leading-snug text-ink">
                            {copy.plan.quizChip(
                              lessonLabel(entry.quiz.lessonId),
                              entry.quiz.roundNo,
                            )}
                            {entry.quiz.status === "done" && !editing
                              ? copy.plan.doneSuffix
                              : ""}
                          </p>
                        </div>
                      );
                    }
                    const isLesson = entry.type === "lesson";
                    const text = isLesson
                      ? `${copy.plan.lessonChip(lessonLabel(entry.lessonId))}${entry.done && !editing ? copy.plan.doneSuffix : ""}`
                      : entry.approval === "approved"
                        ? copy.plan.restApproved
                        : copy.plan.restPending;
                    return (
                      <div
                        key={`m${idx}`}
                        className={`flex w-full items-start justify-between gap-1 rounded-[10px] p-2 ${isLesson ? "bg-meadow" : "bg-cream"}`}
                      >
                        <p className="w-[92px] font-display text-[14px] leading-snug text-ink">
                          {text}
                        </p>
                        {editing ? (
                          <button
                            type="button"
                            aria-label={copy.plan.removeAria(text)}
                            disabled={busy}
                            onClick={(e) => {
                              e.stopPropagation();
                              void clearDay(date);
                            }}
                            className="-mt-1 -mr-1 flex h-7 w-7 shrink-0 items-center justify-center text-sm text-ink"
                          >
                            ×
                          </button>
                        ) : null}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}

        {editing ? (
          <>
            {/* 가르칠 차시, 밀린 쪽지시험, 쉬는 날: 이름표 칸과 칩 칸을 같은 격자로 맞춘다 */}
            <div className="absolute top-[326px] left-6 flex w-[928px] flex-col divide-y-2 divide-wood-light overflow-hidden rounded-2xl bg-cream">
              <div className="flex min-h-[118px] items-center gap-6 px-5 py-3">
                <p className="w-[110px] shrink-0 text-base text-ink">
                  {copy.plan.tray.lessons}
                </p>
                <div className="flex flex-1 flex-wrap items-center gap-x-5 gap-y-2.5">
                  {lessonChips.map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onPointerDown={(e) => startDrag(e, chip)}
                      className={`${CHIP_BASE} ${chip.className} ${selected?.key === chip.key ? "ring-4 ring-leaf-dark/50" : ""}`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex min-h-[70px] items-center gap-6 px-5 py-2">
                <p className="w-[110px] shrink-0 text-base text-ink">
                  {copy.plan.tray.overdue}
                </p>
                <div className="flex flex-1 flex-wrap items-center gap-3">
                  {overdueChips.map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onPointerDown={(e) => startDrag(e, chip)}
                      className={`${CHIP_BASE} ${chip.className} ${selected?.key === chip.key ? "ring-4 ring-leaf-dark/50" : ""}`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex min-h-[70px] items-center gap-6 px-5 py-2">
                <p className="w-[110px] shrink-0 text-base text-ink">
                  {copy.plan.tray.rest}
                </p>
                <div className="flex flex-1 items-center gap-5">
                  <button
                    type="button"
                    onPointerDown={(e) => startDrag(e, restChip)}
                    className={`${CHIP_BASE} ${restChip.className} ${selected?.key === "rest" ? "ring-4 ring-leaf-dark/50" : ""}`}
                  >
                    {restChip.label}
                  </button>
                  <span className="text-sm whitespace-nowrap text-ink-soft">
                    {copy.plan.restNeedsParent}
                  </span>
                  <Button
                    variant="secondary"
                    disabled={!hasPendingRest}
                    onClick={() => setNotice(copy.plan.askedParent)}
                  >
                    <Icon name="mail" className="mr-2" />
                    {copy.plan.askParent}
                  </Button>
                </div>
              </div>
            </div>

            {error || notice || selected ? (
              <p
                role={error ? "alert" : "status"}
                className={`absolute top-[598px] left-6 text-sm ${error ? "text-coral-dark" : "text-leaf-dark"}`}
              >
                {error ??
                  notice ??
                  (selected ? copy.plan.selectedChip(selected.label) : "")}
              </p>
            ) : null}
            <p className="absolute bottom-6 left-6 text-sm text-ink-soft">
              {copy.plan.autoNote}
            </p>
          </>
        ) : (
          <>
            <div className="absolute top-[326px] left-6 flex h-[310px] w-[280px] flex-col gap-2.5 overflow-y-auto rounded-2xl bg-cream p-5">
              <h3 className="font-display text-xl text-ink">
                {copy.plan.todoTitle}
              </h3>
              {todoRows.map((row) => (
                <div key={row.key} className="flex items-center gap-2.5">
                  <span
                    aria-hidden
                    className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md border-2 border-wood-dark text-xs ${
                      row.done ? "bg-leaf-dark text-paper" : "bg-paper"
                    }`}
                  >
                    {row.done ? "✓" : ""}
                  </span>
                  <p
                    className={`text-base ${row.done ? "text-ink-soft" : "text-ink"}`}
                  >
                    {row.label}
                  </p>
                </div>
              ))}
            </div>
            {/* 차시별 상태: 나무 그림을 크게 보이고 이름과 설명을 아래에 둔다 */}
            <div className="absolute top-[326px] left-[318px] flex h-[310px] w-[634px] flex-col gap-3 overflow-y-auto rounded-2xl bg-cream p-5">
              <h3 className="font-display text-xl text-ink">
                {copy.plan.statusTitle}
              </h3>
              <div className="grid grid-cols-3 gap-3">
                {statusRows.map((row) => (
                  <div
                    key={row.id}
                    className="flex flex-col items-center gap-0.5 rounded-[14px] bg-paper px-2 py-2.5 text-center"
                  >
                    <Image
                      src={`/images/map/tree-${row.bloom}.svg`}
                      alt=""
                      width={48}
                      height={48}
                      className="shrink-0"
                    />
                    <p className="font-display text-base text-ink">
                      {row.title}
                    </p>
                    <p className="text-[13px] text-ink-soft">{row.sub}</p>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </section>

      {drag?.moved
        ? createPortal(
            <div
              className={`${CHIP_BASE} ${drag.spec.className} pointer-events-none fixed z-50 rotate-6 shadow-[0px_10px_16px_0px_#4a33264d]`}
              style={{
                left: drag.x,
                top: drag.y,
                transform: "translate(-50%, -50%) rotate(6deg)",
              }}
            >
              {drag.spec.label}
            </div>,
            document.body,
          )
        : null}
    </Stage>
  );
}
