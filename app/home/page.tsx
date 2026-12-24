"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Icon } from "@/components/ui/Icon";
import type { Child, HomeTask, UnitSummary } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Stage } from "@/components/ui/Stage";
import { HomeWorld, type WorldStatus } from "@/components/world/HomeWorld";

type Point = { x: number; y: number };
type ZoneLayout = {
  hot: { x: number; y: number; w: number; h: number };
  chip: Point;
  stand: Point;
};

// 과학 섬 그림 위의 구역 자리 (Figma B0). 단원 이름은 데이터에서 오고, 여기에는 자리만 둔다.
const ZONE_LAYOUT: Record<number, ZoneLayout> = {
  1: {
    hot: { x: 106, y: 528, w: 168, h: 112 },
    chip: { x: 120.5, y: 646 },
    stand: { x: 142, y: 530 },
  },
  2: {
    hot: { x: 386, y: 538, w: 168, h: 112 },
    chip: { x: 406, y: 656 },
    stand: { x: 422, y: 540 },
  },
  3: {
    hot: { x: 486, y: 368, w: 168, h: 112 },
    chip: { x: 500.5, y: 486 },
    stand: { x: 522, y: 370 },
  },
  4: {
    hot: { x: 294, y: 200, w: 192, h: 122 },
    chip: { x: 307.5, y: 316 },
    stand: { x: 480, y: 236 },
  },
};
const DEFAULT_STAND: Point = { x: 480, y: 236 };

const SUBJECTS = ["science", "social", "math", "history"] as const;
const LOCKED_ISLANDS = [
  { subject: "social", x: 837.5, y: 250 },
  { subject: "math", x: 887.5, y: 412 },
] as const;

function taskLabel(task: HomeTask): string {
  const labels = copy.homeB0.taskCard;
  switch (task.kind) {
    case "resume":
      return labels.resume;
    case "practice":
      return labels.practice;
    case "plan":
      return labels.plan;
    case "missedQuiz":
      return labels.missedQuiz;
    case "quiz":
      return labels.todaysQuiz;
    case "lesson":
      return labels.todaysLesson;
    case "finished":
      return labels.finished;
    case "free":
      return labels.free;
  }
}

function taskSubtitle(task: HomeTask): string | null {
  switch (task.kind) {
    case "resume":
    case "quiz":
    case "lesson":
    case "missedQuiz":
      return task.title;
    default:
      return null;
  }
}

function taskRoute(task: HomeTask): string | null {
  switch (task.kind) {
    case "resume":
      return task.target === "session"
        ? `/session/${task.id}/keywords`
        : `/quiz/${task.id}`;
    case "practice":
      return "/tutorial";
    case "plan":
      return "/plan";
    case "missedQuiz":
      return `/quiz/${task.quizId}`;
    case "quiz":
      return `/quiz/${task.quizId}`;
    case "lesson":
      return null;
    case "finished":
      return null;
    case "free":
      return null;
  }
}

function chipTone(kind: HomeTask["kind"]): string {
  if (kind === "quiz" || kind === "missedQuiz") return "bg-sky";
  if (kind === "lesson" || kind === "free") return "bg-meadow";
  return "bg-paper";
}

function standFor(unit: UnitSummary | undefined): Point {
  return (unit && ZONE_LAYOUT[unit.order]?.stand) ?? DEFAULT_STAND;
}

// B0. 홈 (docs/screens.md B0).
export default function HomePage() {
  const router = useRouter();
  const [child, setChild] = useState<Child | null>(null);
  const [units, setUnits] = useState<UnitSummary[] | null>(null);
  const [bloomCounts, setBloomCounts] = useState<
    Record<string, { bloomed: number; total: number }>
  >({});
  const [tasks, setTasks] = useState<HomeTask[]>([]);
  const [selectedUnit, setSelectedUnit] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [world, setWorld] = useState<WorldStatus>("loading");
  const [semester, setSemester] = useState<"5-1" | "5-2">("5-1");
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const childId = await api.getCurrentChildId();
      if (!childId) {
        router.replace("/profiles");
        return;
      }
      const [children, unitList] = await Promise.all([
        api.getChildren(),
        api.getUnits(),
      ]);
      const found = children.find((c) => c.id === childId) ?? null;
      if (cancelled) return;
      setChild(found);
      setUnits(unitList);
      if (!found) return;

      const task = await api.getHomeTask(found.id);
      if (!cancelled) setTasks(task ? [task] : []);

      const counts: Record<string, { bloomed: number; total: number }> = {};
      await Promise.all(
        unitList
          .filter((u) => u.ready)
          .map(async (u) => {
            const map = await api.getUnitMap(found.id, u.id);
            counts[u.id] = {
              bloomed: map.nodes.filter((n) => n.bloom !== "none").length,
              total: map.nodes.length,
            };
          }),
      );
      if (!cancelled) setBloomCounts(counts);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleStartLesson(lessonId: string) {
    if (!child || creating) return;
    setCreating(true);
    const session = await api.createSession({ childId: child.id, lessonId });
    router.push(`/session/${session.id}/keywords`);
  }

  async function handleTaskClick(task: HomeTask) {
    const route = taskRoute(task);
    if (route) {
      router.push(route);
      return;
    }
    if (task.kind === "lesson") await handleStartLesson(task.lessonId);
    if (task.kind === "free") {
      const open = units?.find((u) => u.ready);
      if (open) router.push(`/units/${open.id}`);
    }
  }

  if (!child || !units) return null;

  const semesterUnits = units.filter((u) => u.semester === semester);
  const readyUnit = semesterUnits.find((u) => u.ready);
  const selected = semesterUnits.find((u) => u.id === selectedUnit);
  const teacherAt = standFor(selected ?? readyUnit);
  const balloonAt = {
    x: Math.min(Math.max(teacherAt.x + 100, 16), 1024 - 228),
    y: Math.max(teacherAt.y - 140, 16),
  };
  const today = new Date().toLocaleDateString("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "long",
  });

  return (
    <Stage>
      {/* 3D 섬이 준비되면 화면이 켜진다. 준비되는 동안에는 아무것도 보이지 않고 눌러지지도 않는다 */}
      <div
        className={`absolute inset-0 transition-opacity duration-300 ${world === "loading" ? "pointer-events-none opacity-0" : "opacity-100"}`}
      >
        {/* 과학 섬: 3D 장면. 3D를 쓸 수 없을 때만 그림과 선생님 그림을 대신 보여준다 */}
        <HomeWorld
          teacherLook={child.teacher}
          teacherFeet={{ x: teacherAt.x + 48, y: teacherAt.y + 130 }}
          onStatus={setWorld}
          fallback={
            <>
              <Image
                src="/images/map/island.svg"
                alt=""
                width={1024}
                height={768}
                priority
                className="absolute inset-0"
              />
              <div
                className="absolute h-[130px] w-24 transition-all duration-700 motion-reduce:transition-none"
                style={{ left: teacherAt.x, top: teacherAt.y }}
              >
                <Image
                  src="/images/map/teacher-big.svg"
                  alt=""
                  width={96}
                  height={130}
                />
              </div>
            </>
          }
        />

        {/* 대단원 구역: 눌러서 선생님(나)를 걸어가게 하는 자리 */}
        {semesterUnits.map((unit) => {
          const layout = ZONE_LAYOUT[unit.order];
          if (!layout) return null;
          return (
            <div key={unit.id}>
              <button
                type="button"
                aria-label={unit.title}
                disabled={!unit.ready}
                onClick={() => setSelectedUnit(unit.id)}
                className="absolute rounded-3xl disabled:cursor-default"
                style={{
                  left: layout.hot.x,
                  top: layout.hot.y,
                  width: layout.hot.w,
                  height: layout.hot.h,
                }}
              />
              <span
                className={`pointer-events-none absolute rounded-full px-3 py-1 whitespace-pre ${
                  unit.ready
                    ? "bg-paper font-display text-[15px] text-ink shadow-[0px_4px_8px_0px_#4a33262e]"
                    : "bg-cream text-xs text-ink-soft"
                }`}
                style={{ left: layout.chip.x, top: layout.chip.y }}
              >
                {unit.ready
                  ? copy.homeB0.zoneChip(unit.order, unit.title)
                  : copy.homeB0.zoneChipPreparing(unit.order, unit.title)}
              </span>
            </div>
          );
        })}

        {/* 잠긴 과목 섬 */}
        {LOCKED_ISLANDS.map((island) => (
          <span
            key={island.subject}
            className="pointer-events-none absolute inline-flex items-center gap-1 rounded-full bg-paper/85 px-3 py-1 text-[11px] whitespace-nowrap text-ink-soft"
            style={{ left: island.x, top: island.y }}
          >
            <Icon name="lock" />
            {copy.homeB0.lockedIsland(copy.homeB0.subjectTabs[island.subject])}
          </span>
        ))}

        {/* 거점 말풍선 */}
        {selected ? (
          <div
            className="absolute flex flex-col items-center gap-2 rounded-[20px] border-2 border-wood-light bg-paper px-4 py-2.5"
            style={{ left: balloonAt.x, top: balloonAt.y }}
          >
            <p className="font-display text-[22px] whitespace-nowrap text-ink">
              {selected.title}
            </p>
            {bloomCounts[selected.id] ? (
              <span className="rounded-full bg-meadow px-3 py-[3px] text-[13px] whitespace-nowrap text-ink">
                {copy.homeB0.bloomedLessons(
                  bloomCounts[selected.id].bloomed,
                  bloomCounts[selected.id].total,
                )}
              </span>
            ) : null}
            <Button
              className="h-[55px]"
              onClick={() => router.push(`/units/${selected.id}`)}
            >
              {copy.homeB0.enterUnit}
            </Button>
          </div>
        ) : null}

        {/* 과목 탭 */}
        <div className="absolute top-5 left-6 flex gap-2">
          {SUBJECTS.map((s) =>
            s === "science" ? (
              <span
                key={s}
                aria-current="page"
                className="flex h-[38px] items-center rounded-xl bg-leaf-dark px-[18px] font-display text-[17px] text-paper"
              >
                {copy.homeB0.subjectTabs[s]}
              </span>
            ) : (
              <button
                key={s}
                type="button"
                onClick={() =>
                  setNotice(copy.homeB0.subjectPreparing(copy.homeB0.subjectTabs[s]))
                }
                className="flex h-[38px] items-center gap-1.5 rounded-xl bg-paper px-[18px] text-[17px] whitespace-pre text-ink-soft"
              >
                <Icon name="lock" />
                {copy.homeB0.lockedTab(copy.homeB0.subjectTabs[s])}
              </button>
            ),
          )}
        </div>

        {/* 학기 토글 */}
        <div className="absolute top-[72px] left-6 flex overflow-clip rounded-xl bg-paper">
          {(["5-1", "5-2"] as const).map((value, i) => (
            <button
              key={value}
              type="button"
              aria-pressed={semester === value}
              onClick={() => {
                setSemester(value);
                setSelectedUnit(null);
              }}
              className={`flex h-[27px] items-center rounded-[10px] px-[18px] text-[15px] ${
                semester === value ? "bg-sun text-ink" : "text-ink-soft"
              }`}
            >
              {i === 0 ? copy.homeB0.semesterToggle.first : copy.homeB0.semesterToggle.second}
            </button>
          ))}
        </div>

        {/* 오른쪽 위 버튼 */}
        <div className="absolute top-5 left-[684px] flex items-center gap-2.5">
          <Button
            variant="secondary"
            className="h-[59px]"
            onClick={() => router.push("/plan")}
          >
            <Icon name="calendar" className="mr-2" />
            {copy.homeB0.plan}
          </Button>
          <Button
            variant="secondary"
            className="h-[59px]"
            onClick={() => router.push("/mypage")}
          >
            <Icon name="smile" className="mr-2" />
            {copy.homeB0.mypage}
          </Button>
        </div>

        {/* 오늘 할 일 */}
        <section className="absolute right-5 bottom-5 flex w-[284px] flex-col gap-2.5 rounded-[20px] border-2 border-wood-light bg-paper p-[18px]">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <h2 className="font-display text-2xl text-ink">
              {copy.homeB0.todayTitle}
            </h2>
            <span className="text-[13px] text-ink-soft">{today}</span>
          </div>
          {tasks.map((task, i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-2 rounded-[14px] bg-cream p-2.5"
            >
              <div className="flex min-w-0 flex-col items-start gap-1">
                {copy.homeB0.taskChip[task.kind] ? (
                  <span
                    className={`rounded-full px-3 py-1 text-xs text-ink ${chipTone(task.kind)}`}
                  >
                    {copy.homeB0.taskChip[task.kind]}
                  </span>
                ) : null}
                <p className="font-display text-[17px] text-ink">
                  {taskSubtitle(task) ?? taskLabel(task)}
                </p>
              </div>
              {task.kind !== "finished" ? (
                <Button onClick={() => handleTaskClick(task)}>
                  {copy.homeB0.start}
                </Button>
              ) : null}
            </div>
          ))}
        </section>

        {/* 준비 중인 과목 안내 */}
        {notice ? (
          <p
            role="status"
            className="absolute top-[116px] left-6 rounded-full bg-ink px-4 py-2 text-[15px] text-paper shadow-[0px_4px_8px_0px_#4a33262e]"
          >
            {notice}
          </p>
        ) : null}
      </div>
    </Stage>
  );
}
