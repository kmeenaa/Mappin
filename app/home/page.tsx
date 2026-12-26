"use client";

import { WarmLight } from "@/components/home/WarmLight";
import { useSkyLook } from "@/components/home/useSkyLook";
import { rgba } from "@/lib/rules/timeOfDay";
import { useBgm } from "@/lib/sound/bgm";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Icon } from "@/components/ui/Icon";
import type { Child, Garden, HomeTask, Letter, TreeStage, UnitSummary, Village } from "@/lib/types";
import { dueDateText } from "@/lib/rules/dueDateLabel";
import { Button } from "@/components/ui/Button";
import { DevPanel } from "@/components/home/DevPanel";
import { Logo } from "@/components/ui/Logo";
import { LoadingCover } from "@/components/ui/LoadingCover";
import { Stage } from "@/components/ui/Stage";
import { GardenPrompt } from "@/components/home/GardenPrompt";
import { gardenLines } from "@/content/guide";
import { HomeWorld, type WaterJob, type WorldStatus } from "@/components/world/HomeWorld";
import { playSfx } from "@/lib/sound/sfx";
import {
  HOME_BOARD,
  HOME_PLANTER,
} from "@/components/world/villageHomeLayout";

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
      if (task.target === "session") return `/session/${task.id}/keywords`;
      if (task.target === "check") return `/session/${task.id}/check`;
      return `/quiz/${task.id}`;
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

// B0. 홈 (docs/screens.md B0). 학교 앞 마을.
// 확대할 물건의 가운데(도화지 좌표)와 배율. 그 물건이 도화지 가운데에 오게 옮긴다.
const ZOOMS = {
  garden: { cx: HOME_PLANTER.at.x, cy: 490, scale: 2.2 },
  board: { cx: 872, cy: 356, scale: 2.8 },
} as const;
function zoomTransform(zoom: "garden" | "board" | null): string {
  if (!zoom) return "none";
  const { cx, cy, scale } = ZOOMS[zoom];
  return `translate(${512 - cx * scale}px, ${384 - cy * scale}px) scale(${scale})`;
}

// 게시판에 붙는 봉투 자리(게시판 왼쪽 위 기준)와 기울기. 가장 최근 편지 3통까지 붙는다
// 코르크 판(두 기둥 사이)은 게시판 누르는 자리의 왼쪽 위에서 가로 20~94, 세로 38~89 안쪽이다(3D 모델이 누르는 자리보다 안쪽으로 들어가 있음).
// 봉투 크기는 32×23이고 기울어도 이 안에 들도록 둔다.
const BOARD_PINS = [
  { x: 25, y: 44, r: -7 },
  { x: 40, y: 58, r: 4 },
  { x: 55, y: 46, r: -4 },
];

export default function HomePage() {
  useBgm();
  const sky = useSkyLook();
  const router = useRouter();
  const [child, setChild] = useState<Child | null>(null);
  const [units, setUnits] = useState<UnitSummary[] | null>(null);
  const [village, setVillage] = useState<Village | null>(null);
  const [today, setToday] = useState("");
  // 오늘 자란 나무 ("오늘 할 일 끝!" 카드에 보여 준다)
  const [grownToday, setGrownToday] = useState<TreeStage[]>([]);
  const [tasks, setTasks] = useState<HomeTask[]>([]);
  const [creating, setCreating] = useState(false);
  const [world, setWorld] = useState<WorldStatus>("loading");
  // 화단 (B0, B2)
  const [gardenPrompt, setGardenPrompt] = useState<"ask" | "bloom" | null>(null);
  const [watering, setWatering] = useState(false);
  const [pouring, setPouring] = useState(false);
  const [waterJob, setWaterJob] = useState<WaterJob | null>(null);
  const waterRequest = useRef<Promise<Garden> | null>(null);
  const [gardenBubble, setGardenBubble] = useState(false);
  const [teacherAct, setTeacherAct] = useState<{ animation: string; nonce: number }>({ animation: "wave", nonce: 0 });
  // 확대해서 보는 물건 (화단, 게시판)
  const [zoom, setZoom] = useState<"garden" | "board" | null>(null);
  // 편지 (B5): 읽지 않은 편지 봉투가 B2 뒤에 떨어진다. 열지 않고 나가면 다음 접속 때 다시 떨어진다.
  const [letters, setLetters] = useState<Letter[]>([]);
  // 개발 중 효과가 두 번 돌아도 "오늘 처음 들어옴"을 한 번만 물어보도록 요청을 한 번만 보낸다.
  const villageRequest = useRef<Promise<Village> | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const childId = await api.getCurrentChildId();
      if (!childId) {
        router.replace("/profiles");
        return;
      }
      const [children, unitList] = await Promise.all([api.getChildren(), api.getUnits()]);
      const found = children.find((c) => c.id === childId) ?? null;
      if (cancelled) return;
      setChild(found);
      setUnits(unitList);
      if (!found) return;

      villageRequest.current ??= api.getVillage(found.id);
      const [villageNow, todayNow] = await Promise.all([villageRequest.current, api.getToday(found.id)]);
      if (!cancelled) {
        setToday(todayNow);
        setVillage(villageNow);
        if (villageNow.garden.canWaterToday) setGardenPrompt("ask");
      }

      const arrived = await api.getLetters(found.id);
      if (!cancelled) setLetters([...arrived].sort((a, b) => a.arrivedOn.localeCompare(b.arrivedOn)));

      const homeTasks = await api.getHomeTasks(found.id);
      if (!cancelled) setTasks(homeTasks);

      const maps = await Promise.all(unitList.filter((u) => u.ready).map((u) => api.getUnitMap(found.id, u.id)));
      if (!cancelled) setGrownToday(maps.flatMap((m) => m.nodes.filter((n) => n.grewToday).map((n) => n.tree)));
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  // 스페이스 키: 선생님이 점프한다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      setTeacherAct((a) => ({ animation: "jump", nonce: a.nonce + 1 }));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const closeGardenPrompt = useCallback(() => setGardenPrompt(null), []);

  // B2: 출근 체크 버튼을 누르면 선생님이 화단 뒤로 걸어가 물을 붓고 제자리로 돌아온다. 물을 붓기 시작할 때 서버에도 알린다.
  function applyWatered(next: Garden) {
    setVillage((v) => (v ? { ...v, garden: next } : v));
    if (next.current.stage === "bloom") {
      playSfx("grow");
      setGardenPrompt("bloom");
      window.setTimeout(() => setGardenPrompt(null), 2200);
    }
  }

  async function handleWater() {
    if (!child || watering) return;
    setWatering(true);
    setGardenPrompt(null); // 안내창을 닫아 선생님이 걸어가는 모습이 보이게 한다
    if (world !== "ready") {
      // 3D를 못 쓰면 걷는 연출 없이 예전처럼 잠깐 기다렸다가 결과를 보여 준다
      playSfx("water");
      const [next] = await Promise.all([api.waterGarden(child.id), new Promise((resolve) => window.setTimeout(resolve, 2000))]);
      applyWatered(next);
      setWatering(false);
      return;
    }
    const childId = child.id;
    setWaterJob({
      nonce: (waterJob?.nonce ?? 0) + 1,
      onPourStart: () => {
        setPouring(true);
        playSfx("water");
        setTeacherAct((a) => ({ animation: "water", nonce: a.nonce + 1 }));
        waterRequest.current = api.waterGarden(childId);
      },
      onPourEnd: () => {
        setPouring(false);
        void waterRequest.current?.then(applyWatered);
      },
      onFinish: () => {
        setWatering(false);
        setWaterJob(null);
      },
    });
  }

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
      if (!child?.student) {
        router.push("/student/new");
        return;
      }
      goForest();
    }
  }

  // 화단은 확대해서 꽃이 핀 날을 보여 주고, 게시판은 확대한 뒤 받은 편지함(B5)으로 간다.
  const unreadCount = letters.filter((l) => !l.readAt).length;

  function zoomTo(target: "garden" | "board") {
    setZoom(target);
    if (target === "garden") setGardenBubble(true);
    else window.setTimeout(() => router.push("/letters"), 750);
  }

  function zoomOut() {
    setZoom(null);
    setGardenBubble(false);
  }

  // 숲(B1)으로.
  function goForest() {
    router.push("/forest");
  }

  if (!child || !units || !village) return null;

  const garden = village.garden;

  return (
    <Stage className="bg-[#6fb8e6]">
      {/* 서비스 이름 */}
      <span className="pointer-events-none absolute top-[14px] left-5 z-30">
        <Logo name={copy.start.serviceName} size={34} />
      </span>
      <DevPanel childId={child.id} teacher={child.teacher} animal={child.student?.animal ?? null} />

      {/* 마을: 화단이나 게시판을 누르면 그 물건이 가운데 오도록 확대한다 */}
      <div
        className="absolute inset-0 origin-top-left transition-transform duration-700 ease-in-out motion-reduce:transition-none"
        style={{ transform: zoomTransform(zoom) }}
      >
      {/* 하늘, 구름, 뒤 숲 언덕, 마당, 숲으로 가는 길 */}
      {/* 도화지 밖(화면 좌우, 위아래 여백)까지 하늘, 언덕, 마당이 이어져 모서리에서 끊기지 않는다 */}
      <div aria-hidden className="absolute inset-0">
        <div className="absolute" style={{ left: -3000, top: -3000, width: 7024, height: 3400, background: `linear-gradient(to bottom,${sky.skyTop} 3000px,${sky.skyBottom} 3320px)` }} />
        <div className="absolute" style={{ left: -3000, top: 320, width: 7024, height: 3480, perspective: 1400, perspectiveOrigin: "3512px 0px" }}>
          {/* 땅을 뒤로 눕혀서 지평선 쪽 무늬는 작고 가까운 쪽은 크게 보이게 한다(원근) */}
          <div
            className="absolute inset-x-0 top-0 bg-[#a9d483]"
            style={{ height: 1000, transformOrigin: "50% 0", transform: "rotateX(65deg)", backgroundImage: "url(/images/village/grass-tri.svg)", backgroundSize: "72px 72px" }}
          />
          <div className="absolute inset-x-0 bg-[#a9d483]" style={{ top: 1000, height: 2480 }} />
        </div>
        <Image src="/images/village/road.svg" alt="" width={1024} height={920} className="absolute" style={{ left: 0, top: 0 }} />
      </div>

      {/* 3D 마을이 준비되면 화면이 켜진다. 준비되는 동안에는 아무것도 보이지 않고 눌러지지도 않는다 */}
      <div
        className={`absolute inset-0 transition-opacity duration-300 ${world === "loading" ? "pointer-events-none opacity-0" : "opacity-100"}`}
      >
        <HomeWorld
          teacherLook={child.teacher}
          villageStage={village.villageStage}
          garden={{ stage: garden.current.stage, bloomedCount: garden.bloomed.length, watering, pouring }}
          teacherAct={teacherAct}
          controls={zoom === null && gardenPrompt === null && !watering && world === "ready"}
          waterJob={waterJob}
          lightColor={sky.light}
          onStatus={setWorld}
          fallback={null}
        />
      </div>

      {/* 따뜻한 조명: 시각에 따라 색이 바뀐다 */}
      <WarmLight look={sky} />

      {/* 게시판: 누르면 확대한 뒤 받은 편지함(B5) */}
      <button
        type="button"
        aria-label={copy.homeB0.boardAria}
        onClick={() => zoomTo("board")}
        className="absolute"
        style={{ left: HOME_BOARD.x, top: HOME_BOARD.y, width: HOME_BOARD.w, height: HOME_BOARD.h }}
      >
        {letters.slice(-3).map((letter, i) => (
          <span
            key={letter.id}
            className="absolute h-[23px] w-[32px]"
            style={{ left: BOARD_PINS[i].x, top: BOARD_PINS[i].y, transform: `rotate(${BOARD_PINS[i].r}deg)` }}
          >
            <Image src="/images/map/letter-envelope.svg" alt="" width={32} height={23} className="drop-shadow-[0px_1px_2px_#4a332666]" />
            {letter.readAt ? null : (
              <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-paper bg-coral" />
            )}
          </span>
        ))}
      </button>

      {/* 화단: 누르면 꽃이 핀 날짜를 작은 말풍선으로 보여 준다 */}
      <button
        type="button"
        aria-label={copy.homeB0.garden.aria}
        onClick={() => zoomTo("garden")}
        className="absolute"
        style={{
          left: HOME_PLANTER.at.x - HOME_PLANTER.width / 2,
          top: HOME_PLANTER.at.y - HOME_PLANTER.height,
          width: HOME_PLANTER.width,
          height: HOME_PLANTER.height,
        }}
      />
      </div>

      {/* 눌러서 확대해 볼 수 있다는 표시. 마을이 켜지고 확대 중이 아닐 때만 보인다 */}
      {world === "ready" && zoom === null && gardenPrompt === null ? (
        <>
          <button
            type="button"
            onClick={() => zoomTo("board")}
            className="home-hint absolute z-10 flex items-center gap-1.5 rounded-full border-2 border-wood-light bg-paper px-3 py-1 text-[13px] text-wood-dark shadow-[0px_3px_8px_0px_#4a332626] hover:brightness-95"
            style={{ left: HOME_BOARD.x + HOME_BOARD.w / 2 - 52, top: HOME_BOARD.y - 40 }}
          >
            <Icon name="search" />
            {copy.homeB0.hintBoard}
            {unreadCount > 0 ? (
              <span className="rounded-full bg-coral px-1.5 text-[12px] leading-[18px] text-paper">{copy.homeB0.unreadBadge(unreadCount)}</span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => zoomTo("garden")}
            className="home-hint absolute z-10 flex items-center gap-1.5 rounded-full border-2 border-wood-light bg-paper px-3 py-1 text-[13px] text-wood-dark shadow-[0px_3px_8px_0px_#4a332626] hover:brightness-95"
            style={{ left: HOME_PLANTER.at.x - 42, top: HOME_PLANTER.at.y + 16 }}
          >
            <Icon name="search" />
            {copy.homeB0.hintGarden}
          </button>
        </>
      ) : null}

      {/* 3D 마을을 불러오는 동안은 화면 전체를 덮어 준비 과정이 보이지 않게 한다. 마을이 켜지면 걷힌다 */}
      {world === "loading" ? <LoadingCover message={copy.homeB0.loading} /> : null}

      {/* 확대 중에는 아무 데나 누르거나 "마을로"를 눌러 되돌아온다 */}
      {zoom === "garden" ? (
        <>
          <button type="button" aria-label={copy.homeB0.zoomBack} onClick={zoomOut} className="absolute inset-0 z-10 cursor-zoom-out" />
          <button
            type="button"
            onClick={zoomOut}
            className="absolute top-5 left-1/2 z-20 -translate-x-1/2 rounded-full border-2 border-wood-light bg-paper px-5 py-2 font-display text-lg text-wood-dark shadow-[0px_4px_10px_0px_#4a332626] hover:brightness-95"
          >
            {copy.homeB0.zoomBack}
          </button>
        </>
      ) : null}

      {gardenBubble ? (
        <span
          className="absolute z-20 -translate-x-1/2 rounded-2xl border-2 border-wood-light bg-paper px-3 py-1.5 text-[13px] whitespace-nowrap text-ink shadow-[0px_3px_6px_0px_#4a332626]"
          style={{ left: 512, top: 210 }}
        >
          {garden.bloomed.length > 0
            ? copy.homeB0.garden.bloomedOn(garden.bloomed.map((b) => b.bloomedOn.slice(5).replace("-", "월 ") + "일"))
            : copy.homeB0.garden.growing}
        </span>
      ) : null}

      {/* 학습계획표, 마이페이지, 그 아래 숲으로 */}
      <div className="absolute top-5 right-5 flex flex-col items-end gap-2.5">
        <div className="flex gap-2.5">
          <Button variant="secondary" className="h-[59px]" onClick={() => router.push("/plan")}>
            <Icon name="calendar" className="mr-2" />
            {copy.homeB0.plan}
          </Button>
          <Button variant="secondary" className="h-[59px]" onClick={() => router.push("/mypage")}>
            <Icon name="smile" className="mr-2" />
            {copy.homeB0.mypage}
          </Button>
        </div>
        <Button variant="secondary" className="h-[59px]" onClick={goForest}>
          <Icon name="tree" className="mr-2" />
          {copy.homeB0.toForest}
        </Button>
      </div>

      {/* 오늘 할 일 */}
      <section className="absolute right-5 bottom-5 flex w-max min-w-[284px] max-w-[470px] flex-col gap-2.5 rounded-[20px] border-2 border-wood-light bg-paper p-[18px] shadow-[0px_8px_24px_0px_#4a33262e]">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <h2 className="font-display text-2xl text-ink">{copy.homeB0.todayTitle}</h2>
          <span className="text-[13px] text-ink-soft">{dueDateText(today)}</span>
        </div>
        {tasks.map((task, i) => (
          <div key={i} className="flex items-center justify-between gap-2 rounded-[14px] bg-cream p-2.5">
            <div className="flex min-w-0 flex-col items-start gap-1">
              {copy.homeB0.taskChip[task.kind] ? (
                <span className="rounded-full border-2 border-wood-light bg-paper px-3 py-0.5 text-xs text-wood-dark">
                  {copy.homeB0.taskChip[task.kind]}
                </span>
              ) : null}
              <p className="font-display text-[17px] text-ink">{taskSubtitle(task) ?? taskLabel(task)}</p>
              {task.kind === "finished" && grownToday.length > 0 ? (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-ink-soft">{copy.homeB0.grownTodayTitle}</span>
                  {grownToday.map((stage, n) => (
                    <Image
                      key={n}
                      src={`/images/map/tree-${stage}.svg`}
                      alt={copy.unitMap.treeLabels[stage]}
                      width={28}
                      height={28}
                    />
                  ))}
                </div>
              ) : null}
            </div>
            {task.kind !== "finished" ? (
              <Button className="w-[72px] shrink-0 px-0 whitespace-nowrap" onClick={() => handleTaskClick(task)}>
                {copy.homeB0.start}
              </Button>
            ) : null}
          </div>
        ))}
      </section>

      {/* B2. 화단 물 주기 */}
      {gardenPrompt ? (
        <GardenPrompt
          line={gardenPrompt === "bloom" ? gardenLines.bloom : gardenLines.ask}
          busy={watering}
          canWater={gardenPrompt === "ask"}
          onWater={() => void handleWater()}
          onClose={closeGardenPrompt}
        />
      ) : null}

    </Stage>
  );
}
