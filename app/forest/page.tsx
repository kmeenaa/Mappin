"use client";

import { useBgm } from "@/lib/sound/bgm";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import type { Forest, LessonPublic, TeacherLook, TreeStage } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { BackPill } from "@/components/ui/BackPill";
import { Icon } from "@/components/ui/Icon";
import { LoadingCover } from "@/components/ui/LoadingCover";
import { Stage } from "@/components/ui/Stage";
import { StageBackdrop } from "@/components/ui/StageBackdrop";
import {
  computeForestLayout,
  forestStandPoints,
  lessonShortName,
  ENTRANCE,
  SOIL_OFFSET,
  FOREST_W,
  SPOT,
  type ForestSpot,
} from "@/components/forest/forestLayout";
import { WarmLight } from "@/components/home/WarmLight";
import { skyLook } from "@/lib/rules/timeOfDay";
import { ForestWorld } from "@/components/world/ForestWorld";
import type { WorldStatus } from "@/components/world/WorldCanvas";

const SUBJECT_ORDER = ["science", "social", "math"] as const;
const TREE_BASE_Y = SOIL_OFFSET;
const STAGE_H = 768;
const HEADER_H = 132; // 위에 고정된 머리말이 가리는 높이
const BAND_STICK_TOP = 72; // 열린 단원 띠가 붙는 높이(도화지 위에서부터). 학기 알약과 같은 높이

// B1. 숲 (docs/screens.md B1). 한 과목의 길 위에 단원 띠와 차시 나무가 이어진다.
// 캐릭터 겹은 준비 상태를 따로 알리지 않는다. 길과 나무 겹이 화면을 켜고 끈다.
function noopStatus() {}

const TAP_W = 180; // 누르는 자리 너비

// 단원지도는 시간에 상관없이 늘 낮 조명이다(개발자 모드의 하늘 시각도 따르지 않는다).
const DAY_LOOK = skyLook(12);

export default function ForestPage() {
  useBgm();
  const sky = DAY_LOOK;
  const router = useRouter();
  const scrollRef = useRef<HTMLDivElement>(null);
  // 열린 단원 띠. 위에 붙는 동안 한 줄 띠로 줄이려고 DOM에 직접 표시한다(스크롤마다 화면을 다시 그리지 않는다)
  const bandEls = useRef(new Map<string, { el: HTMLElement; y: number }>());

  const [forest, setForest] = useState<Forest | null>(null);
  const [lessons, setLessons] = useState<LessonPublic[]>([]);
  const [childId, setChildId] = useState<string | null>(null);
  const [teacherLook, setTeacherLook] = useState<TeacherLook>("boy");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [world, setWorld] = useState<WorldStatus>("loading");
  // 차시를 누를 때마다 올라가서 선생님과 학생이 반응한다
  const [pickNonce, setPickNonce] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [semester, setSemester] = useState<"5-1" | "5-2">("5-1");
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cid = await api.getCurrentChildId();
      if (!cid) {
        router.replace("/profiles");
        return;
      }
      const [data, lessonList, children] = await Promise.all([
        api.getForest(cid, { subject: "science" }),
        api.getLessons(),
        api.getChildren(),
      ]);
      if (cancelled) return;
      setChildId(cid);
      setTeacherLook(children.find((c) => c.id === cid)?.teacher ?? "boy");
      setLessons(lessonList);
      setForest(data);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const layout = useMemo(
    () => (forest ? computeForestLayout(forest.units) : null),
    [forest],
  );
  const focus: ForestSpot | null = useMemo(() => {
    if (!layout || !forest?.focusLessonId) return null;
    return (
      layout.spots.find((s) => s.node.lessonId === forest.focusLessonId) ?? null
    );
  }, [layout, forest]);

  // 처음 들어오면 오늘 차시가 화면 가운데에 오도록 스크롤한다.
  useEffect(() => {
    const box = scrollRef.current;
    if (!box || !focus) return;
    box.scrollTop = Math.max(0, focus.cy - (STAGE_H + HEADER_H) / 2 - 50);
  }, [focus]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2400);
    return () => clearTimeout(timer);
  }, [notice]);

  function goSemester(next: "5-1" | "5-2") {
    setSemester(next);
    const y = layout?.semesterY[next];
    scrollRef.current?.scrollTo({
      top: Math.max(0, (y ?? 0) - HEADER_H - 20),
      behavior: "smooth",
    });
  }

  function handleScroll() {
    const second = layout?.semesterY["5-2"];
    const top = scrollRef.current?.scrollTop ?? 0;
    setScrolled(top > 8);
    bandEls.current.forEach(({ el, y }) => {
      el.dataset.stuck = top + BAND_STICK_TOP > y + 4 ? "true" : "false";
    });
    if (second === undefined) return;
    setSemester(top + 300 >= second ? "5-2" : "5-1");
  }

  async function startLesson(lessonId: string) {
    if (!childId || creating) return;
    setCreating(true);
    const session = await api.createSession({ childId, lessonId });
    router.push(`/session/${session.id}/keywords`);
  }

  if (!forest || !layout) return null;

  const selected =
    layout.spots.find((s) => s.node.lessonId === selectedId) ?? null;
  const selectedLesson = lessons.find((l) => l.id === selectedId);
  const stand = focus ? forestStandPoints(focus) : null;
  const trees = layout.spots.map((s) => ({
    at: { x: s.cx, y: s.top + TREE_BASE_Y },
    tree: s.node.tree as TreeStage,
  }));

  const fallbackArt = (
    <>
      <svg
        width={FOREST_W}
        height={layout.height}
        className="pointer-events-none absolute inset-0"
        aria-hidden
      >
        {layout.roadSegments.map((seg, i) => (
          <polyline
            key={i}
            points={seg.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke="#e3c18a"
            strokeWidth={33}
          />
        ))}
      </svg>
      {layout.spots.map((s) => (
        <Image
          key={s.node.lessonId}
          src={`/images/forest/tree-${s.node.tree}.svg`}
          alt=""
          width={100}
          height={100}
          className="pointer-events-none absolute"
          style={{ left: s.cx - 50, top: s.top + 4 }}
        />
      ))}
    </>
  );

  return (
    <Stage className="bg-[#a9d483]">
      <StageBackdrop variant="grass" />
      {/* 숲: 세로로 긴 길. 이 안에서만 스크롤된다 */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="absolute inset-0 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div
          className="relative"
          style={{ width: FOREST_W, height: layout.height }}
        >
          {/* 숲 입구 팻말 */}
          <div
            className="pointer-events-none absolute"
            style={{
              left: ENTRANCE.x,
              top: ENTRANCE.y,
              width: ENTRANCE.width,
              height: ENTRANCE.height,
            }}
          >
            <span className="absolute top-[22px] left-[20px] h-[88px] w-3.5 rounded-[5px] bg-wood-dark" />
            <span className="absolute top-[22px] right-[20px] h-[88px] w-3.5 rounded-[5px] bg-wood-dark" />
            <span className="absolute inset-x-2 top-2.5 flex h-[54px] items-center justify-center rounded-[18px] border-[3px] border-wood-dark bg-wood font-display text-[22px] leading-none text-paper">
              {copy.forest.entrance}
            </span>
          </div>

          {/* 단원 띠. 열린 단원은 그 단원이 끝날 때까지 위에 붙어 있다가 다음 단원이 올라오면 밀려난다 */}
          {layout.bands.map((b, i) =>
            b.unit.locked ? (
              <div
                key={b.unit.unitId}
                className="absolute flex items-center justify-between rounded-[24px] border-2 border-dashed border-wood-light bg-[#ffffff8c] px-6"
                style={{
                  left: b.x,
                  top: b.y,
                  width: b.width,
                  height: b.height,
                }}
              >
                <h2 className="font-display text-[22px] whitespace-nowrap text-wood-dark">
                  {copy.forest.lockedUnitName(b.unit.order, b.unit.title)}
                </h2>
                <p className="flex items-center gap-1.5 text-sm whitespace-nowrap text-ink-soft">
                  <Icon name="lock" />
                  {copy.forest.lockedUnit}
                </p>
              </div>
            ) : (
              <div
                key={b.unit.unitId}
                className="pointer-events-none absolute left-0 z-20"
                style={{
                  top: b.y,
                  width: FOREST_W,
                  height: (layout.bands[i + 1]?.y ?? layout.height) - b.y,
                }}
              >
                <div
                  ref={(el) => {
                    if (el) bandEls.current.set(b.unit.unitId, { el, y: b.y });
                    else bandEls.current.delete(b.unit.unitId);
                  }}
                  data-stuck="false"
                  className="group/band sticky flex h-[120px] items-center justify-between rounded-[30px] border-[3px] border-wood-light bg-paper px-7 shadow-[0px_8px_20px_0px_#4a332626] transition-[height,border-radius] duration-200 data-[stuck=true]:h-14 data-[stuck=true]:rounded-[28px]"
                  style={{ top: BAND_STICK_TOP, marginLeft: b.x, width: b.width }}
                >
                  <div className="flex flex-col gap-1 group-data-[stuck=true]/band:flex-row group-data-[stuck=true]/band:items-baseline group-data-[stuck=true]/band:gap-3">
                    <p className="text-[15px] leading-none text-leaf-dark">
                      {copy.forest.unitLabel(b.unit.semester, b.unit.order)}
                    </p>
                    <h2 className="font-display text-[30px] leading-tight whitespace-nowrap text-wood-dark group-data-[stuck=true]/band:text-[22px]">
                      {b.unit.title}
                    </h2>
                  </div>
                  {/* 아직 아무 나무도 없으면(모두 빈 땅) 점들을 그리지 않는다. 위에 붙어 있을 때는 숨긴다 */}
                  {b.unit.nodes.some((n) => n.tree !== "none") ? (
                    <ul className="flex items-center gap-1 group-data-[stuck=true]/band:hidden">
                      {b.unit.nodes.map((n) => (
                        <li key={n.lessonId}>
                          <Image
                            src={`/images/forest/tree-${n.tree}.svg`}
                            alt=""
                            width={32}
                            height={32}
                          />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>
            ),
          )}

          {/* 튜토리얼 다시 보기 */}
          {layout.tutorial ? (
            <button
              type="button"
              onClick={() => router.push("/tutorial")}
              className="absolute flex items-center gap-1.5 text-[15px] text-leaf-dark hover:underline"
              style={{ left: layout.tutorial.x, top: layout.tutorial.y }}
            >
              <Icon name="redo" />
              {copy.forest.replayTutorial}
            </button>
          ) : null}

          {/* 3D: 단계별 나무와 선생님(나), 내 학생 */}
          <div
            className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${world === "loading" ? "opacity-0" : "opacity-100"}`}
          >
            <ForestWorld
              teacherLook={teacherLook}
              height={layout.height}
              trees={trees}
              road={layout.roadSegments}
              stand={stand}
              pickNonce={pickNonce}
              lightColor={sky.light}
              layer="scenery"
              onStatus={setWorld}
              fallback={fallbackArt}
            />
          </div>

          {/* 학기 줄 (길 위에 보이도록 3D 다음에 그린다) */}
          {layout.dividers.map((d) => (
            <div
              key={d.semester}
              className="pointer-events-none absolute"
              style={{ left: 112, top: d.y, width: 800 }}
            >
              <div className="h-0.5 w-full bg-wood-light" />
              <span className="absolute -top-5 left-[370px] rounded-full border-2 border-wood-light bg-paper px-5 py-1 font-display text-lg text-wood-dark">
                {d.semester}
              </span>
            </div>
          ))}

          {/* 번호, 이름표, 누르는 자리 */}
          {layout.spots.map((s) => {
            const name = lessonShortName(s.node.title);
            return (
              <div key={s.node.lessonId}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(s.node.lessonId);
                    setPickNonce((n) => n + 1);
                  }}
                  aria-label={copy.forest.spotAria(
                    s.node.order,
                    name,
                    copy.forest.treeLabels[s.node.tree],
                  )}
                  className="absolute rounded-[28px]"
                  // 숫자만이 아니라 나무, 흙, 이름표 어디를 눌러도 열린다. 옆 차시 자리와 겹치지 않게 너비는 이웃 사이(190)보다 좁게
                  style={{
                    left: s.cx - TAP_W / 2,
                    top: s.top - 40,
                    width: TAP_W,
                    height: SPOT + 40 + 36,
                  }}
                />
                <span
                  className="pointer-events-none absolute flex h-[34px] w-[34px] items-center justify-center rounded-full bg-wood-dark font-display text-lg text-paper"
                  style={{ left: s.cx + 30, top: s.top + 26 }}
                >
                  {s.node.order}
                </span>
                <span
                  className="pointer-events-none absolute flex justify-center"
                  style={{ left: s.cx - 100, top: s.top + 112, width: 200 }}
                >
                  <span className="rounded-full border-2 border-wood-light bg-paper px-3.5 py-1 font-display text-[17px] leading-tight whitespace-nowrap text-wood-dark shadow-[0px_3px_6px_0px_#4a332622]">
                    {name}
                  </span>
                </span>
              </div>
            );
          })}

          {/* 선생님(나)과 학생은 이름표와 말풍선보다 항상 앞에 보이도록 맨 위 겹에 따로 그린다 */}
          {world !== "failed" && stand ? (
            <div
              className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${world === "loading" ? "opacity-0" : "opacity-100"}`}
            >
              <ForestWorld
                teacherLook={teacherLook}
                height={layout.height}
                trees={trees}
                road={layout.roadSegments}
                stand={stand}
                pickNonce={pickNonce}
                lightColor={sky.light}
                layer="characters"
                onStatus={noopStatus}
                fallback={null}
              />
            </div>
          ) : null}

          {/* 내 학생의 말 */}
          {focus && stand ? (
            <span
              className="pointer-events-none absolute rounded-2xl border-2 border-wood-light bg-paper px-3 py-1.5 text-[13px] whitespace-nowrap text-ink shadow-[0px_3px_6px_0px_#4a332626]"
              style={{ left: stand.bubble.x, top: stand.bubble.y }}
            >
              {copy.forest.studentToday(lessonShortName(focus.node.title))}
            </span>
          ) : null}
        </div>
      </div>

      {/* 길이 머리말 뒤로 지나갈 때 메뉴가 잘 보이도록, 배경색과 같은 그라데이션을 깐다. 도화지 밖 여백까지 이어진다 */}
      <div
        aria-hidden
        className={`pointer-events-none absolute z-10 transition-opacity duration-200 ${scrolled ? "opacity-100" : "opacity-0"}`}
        style={{
          left: -3000,
          top: -3000,
          width: 7024,
          height: 3000 + HEADER_H + 36,
          background: `linear-gradient(to bottom,#a9d483 3000px,#a9d483 ${3000 + HEADER_H - 40}px,#a9d48300 ${3000 + HEADER_H + 36}px)`,
        }}
      />

      {/* 따뜻한 조명: 홈과 같은 시각별 색 */}
      <WarmLight look={sky} />

      {/* 머리말: 스크롤과 상관없이 위에 고정 */}
      <BackPill
        label={copy.forest.backToSchool}
        onClick={() => router.push("/home")}
      />

      <div className="absolute top-5 left-[115px] z-20 flex gap-2">
        {SUBJECT_ORDER.map((id) => {
          const active = id === forest.subject;
          const name = copy.homeB0.subjectTabs[id];
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? "true" : undefined}
              onClick={() =>
                active
                  ? undefined
                  : setNotice(copy.homeB0.subjectPreparing(name))
              }
              className={`flex h-9 items-center gap-1.5 rounded-full px-4 text-[15px] shadow-[0px_3px_8px_0px_#4a332622] ${
                active
                  ? "bg-leaf-dark font-display text-paper"
                  : "border-2 border-wood-light bg-paper text-ink-soft"
              }`}
            >
              {active ? null : <Icon name="lock" />}
              {name}
            </button>
          );
        })}
      </div>

      <div className="absolute top-[72px] left-5 z-20 flex gap-1 rounded-full bg-paper p-1 shadow-[0px_3px_8px_0px_#4a332622]">
        {(["5-1", "5-2"] as const).map((sem) => (
          <button
            key={sem}
            type="button"
            onClick={() => goSemester(sem)}
            className={`h-7 rounded-full px-3.5 text-[13px] ${semester === sem ? "bg-sun font-display text-ink" : "text-ink-soft"}`}
          >
            {sem}
          </button>
        ))}
      </div>

      <div className="absolute top-5 right-5 z-20 flex gap-3">
        <Button
          variant="secondary"
          className="h-[59px]"
          onClick={() => router.push("/plan")}
        >
          <Icon name="calendar" className="mr-1.5" />
          {copy.homeB0.plan}
        </Button>
        <Button
          variant="secondary"
          className="h-[59px]"
          onClick={() => router.push("/mypage")}
        >
          <Icon name="smile" className="mr-1.5" />
          {copy.homeB0.mypage}
        </Button>
      </div>

      {notice ? (
        <p
          role="status"
          className="absolute top-[124px] left-[115px] z-30 rounded-full bg-ink px-4 py-2 text-sm text-paper shadow-lg"
        >
          {notice}
        </p>
      ) : null}

      {/* 차시 카드: 바깥을 누르면 닫힌다 */}
      {selected ? (
        <div
          className="absolute inset-0 z-30"
          onClick={() => setSelectedId(null)}
        >
          <section
            role="dialog"
            aria-label={copy.forest.sheetAria}
            onClick={(e) => e.stopPropagation()}
            className="absolute left-[132px] flex w-[760px] flex-col gap-2.5 rounded-[32px] border-[3px] border-wood-light bg-paper p-7 shadow-[0px_10px_24px_0px_#4a332638]"
            style={{ top: 545 }}
          >
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-[28px] whitespace-nowrap text-wood-dark">
                {copy.forest.lessonTitle(
                  selected.node.order,
                  lessonShortName(selected.node.title),
                )}
              </h2>
              <div className="flex shrink-0 gap-3">
                <Button
                  variant="soft"
                  className="px-6"
                  onClick={() => setSelectedId(null)}
                >
                  {copy.forest.close}
                </Button>
                {selected.node.tree === "none" ? (
                  <Button
                    className="px-6 whitespace-nowrap"
                    disabled={creating}
                    onClick={() => startLesson(selected.node.lessonId)}
                  >
                    {copy.forest.startLesson}
                  </Button>
                ) : (
                  <Button
                    className="px-6 whitespace-nowrap"
                    onClick={() => router.push("/boards")}
                  >
                    {copy.forest.viewBoard}
                  </Button>
                )}
              </div>
            </div>
            {selectedLesson ? (
              <p className="text-base text-ink-soft">
                {copy.forest.question(selectedLesson.todayQuestion)}
              </p>
            ) : null}
            {selected.node.nextQuizDate ? (
              <p className="text-base text-ink-soft">
                {copy.forest.nextQuizDate(selected.node.nextQuizDate)}
              </p>
            ) : null}
            <p className="text-sm text-ink-soft">{copy.forest.treeHint}</p>
          </section>
        </div>
      ) : null}
      {world === "loading" ? (
        <LoadingCover message={copy.forest.loading} />
      ) : null}
    </Stage>
  );
}
