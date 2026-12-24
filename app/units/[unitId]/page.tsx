"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Image from "next/image";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import type {
  UnitMap,
  LessonNode,
  LessonPublic,
  Bloom,
  TeacherLook,
} from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { BackPill } from "@/components/ui/BackPill";
import { Stage } from "@/components/ui/Stage";
import { UnitWorld } from "@/components/world/UnitWorld";
import type { WorldStatus } from "@/components/world/WorldCanvas";

type Point = { x: number; y: number };

// 마을 지도 위의 말뚝 자리 (Figma B1). 번호 0은 연습 말뚝.
const SIGN_LAYOUT: Record<number, Point> = {
  0: { x: 102, y: 604 },
  1: { x: 262, y: 574 },
  2: { x: 422, y: 504 },
  3: { x: 332, y: 374 },
  4: { x: 472, y: 284 },
  5: { x: 632, y: 334 },
  6: { x: 742, y: 234 },
  7: { x: 622, y: 134 },
};
const TEACHER_ENTRY: Point = { x: 178, y: 530 };

const BLOOM_ORDER: Bloom[] = ["none", "sprout", "bud", "half", "full"];
const LEGEND_ICON: Record<Bloom, string> = {
  none: "/images/map/bloom-none.svg",
  sprout: "/images/map/bloom-sprout.svg",
  bud: "/images/map/bloom-bud.svg",
  half: "/images/map/bloom-half.svg",
  full: "/images/map/bloom-full.svg",
};
const FLOWER_ICON: Record<Bloom, string> = {
  none: "/images/map/flower-none.svg",
  sprout: "/images/map/flower-sprout.svg",
  bud: "/images/map/bloom-bud.svg",
  half: "/images/map/bloom-half.svg",
  full: "/images/map/flower-full.svg",
};

// 시안에 자리가 없는 차시(8차시 이후)는 길 아래쪽에 한 줄로 놓는다.
function signPoint(order: number): Point {
  return SIGN_LAYOUT[order] ?? { x: 200 + (order - 8) * 80, y: 700 };
}

function lessonName(title: string): string {
  return title.replace(/^\d+차시\.\s*/, "");
}

// B1. 단원 지도 (docs/screens.md B1). 차시 말뚝과 꽃 단계.
export default function UnitMapPage() {
  const router = useRouter();
  const params = useParams();
  const unitId = params.unitId as string;

  const [unitMap, setUnitMap] = useState<UnitMap | null>(null);
  const [lessons, setLessons] = useState<LessonPublic[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [teacherAt, setTeacherAt] = useState<Point>(TEACHER_ENTRY);
  const [creating, setCreating] = useState(false);
  const [childId, setChildId] = useState<string | null>(null);
  const [teacherLook, setTeacherLook] = useState<TeacherLook>("boy");
  const [world, setWorld] = useState<WorldStatus>("loading");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cid = await api.getCurrentChildId();
      if (!cid) {
        router.replace("/profiles");
        return;
      }
      setChildId(cid);
      const [map, lessonList, children] = await Promise.all([
        api.getUnitMap(cid, unitId),
        api.getLessons(),
        api.getChildren(),
      ]);
      if (cancelled) return;
      setTeacherLook(children.find((c) => c.id === cid)?.teacher ?? "boy");
      setUnitMap(map);
      setLessons(lessonList);
    })();
    return () => {
      cancelled = true;
    };
  }, [router, unitId]);

  // 오늘 수업: 아직 꽃이 없는 첫 차시. 모두 했으면 없음.
  const todayNode = unitMap?.nodes.find((n) => n.bloom === "none") ?? null;
  const todayId = todayNode?.lessonId ?? null;

  // 처음 들어오면 오늘 수업 말뚝으로 선생님(나)가 걸어간다.
  useEffect(() => {
    if (!todayNode) return;
    const sign = signPoint(todayNode.order);
    const timer = setTimeout(() => {
      setSelectedId(todayNode.lessonId);
      setTeacherAt({ x: sign.x + 64, y: sign.y + 8 });
    }, 150);
    return () => clearTimeout(timer);
  }, [todayNode]);

  async function handleStartLesson(lessonId: string) {
    if (!childId || creating) return;
    setCreating(true);
    const session = await api.createSession({ childId, lessonId });
    router.push(`/session/${session.id}/keywords`);
  }

  function pick(node: LessonNode | "practice") {
    if (node === "practice") {
      setSelectedId("practice");
      setTeacherAt({ x: SIGN_LAYOUT[0].x - 84, y: SIGN_LAYOUT[0].y - 44 });
      return;
    }
    const sign = signPoint(node.order);
    setSelectedId(node.lessonId);
    setTeacherAt(
      node.lessonId === todayId
        ? { x: sign.x + 64, y: sign.y + 8 }
        : { x: sign.x - 84, y: sign.y - 44 },
    );
  }

  if (!unitMap) return null;

  const bloomed = unitMap.nodes.filter((n) => n.bloom !== "none").length;
  const selectedNode =
    unitMap.nodes.find((n) => n.lessonId === selectedId) ?? null;
  const lesson = lessons.find((l) => l.id === selectedId);
  const todaySign = todayNode ? signPoint(todayNode.order) : null;
  // 3D 장면에 넘길 자리. 번호 말뚝과 이름표는 이 화면(HTML)이 그린다.
  const flowers = unitMap.nodes
    .filter((node) => !(node.lessonId === todayId && node.bloom === "none"))
    .map((node) => {
      const sign = signPoint(node.order);
      return { at: { x: sign.x + 76, y: sign.y + 72 }, bloom: node.bloom };
    });
  const studentAt = todaySign
    ? { x: todaySign.x - 96, y: todaySign.y + 30 }
    : null;
  const fallbackArt = (
    <>
      <Image
        src="/images/map/village.svg"
        alt=""
        width={1024}
        height={768}
        priority
        className="absolute inset-0"
      />
      {flowers.map((flower, i) => (
        <Image
          key={i}
          src={FLOWER_ICON[flower.bloom]}
          alt=""
          width={48}
          height={48}
          className="pointer-events-none absolute"
          style={{ left: flower.at.x - 24, top: flower.at.y - 42 }}
        />
      ))}
      {todaySign ? (
        <Image
          src="/images/map/student-desk.svg"
          alt=""
          width={110}
          height={110}
          className="pointer-events-none absolute"
          style={{ left: todaySign.x - 122, top: todaySign.y - 44 }}
        />
      ) : null}
      <div
        className="absolute h-[97.5px] w-[72px] transition-all duration-700 motion-reduce:transition-none"
        style={{ left: teacherAt.x, top: teacherAt.y }}
      >
        <Image
          src="/images/map/teacher-small.svg"
          alt=""
          width={72}
          height={98}
        />
      </div>
    </>
  );

  return (
    <Stage className="bg-meadow">
      {/* 3D 마을이 준비되면 화면이 켜진다. 준비되는 동안에는 아무것도 보이지 않고 눌러지지도 않는다 */}
      <div
        className={`absolute inset-0 transition-opacity duration-300 ${world === "loading" ? "pointer-events-none opacity-0" : "opacity-100"}`}
      >
        {/* 마을: 3D 장면. 3D를 쓸 수 없을 때만 그림을 대신 보여준다 */}
        <UnitWorld
          teacherLook={teacherLook}
          teacherFeet={{ x: teacherAt.x + 36, y: teacherAt.y + 98 }}
          flowers={flowers}
          studentAt={studentAt}
          onStatus={setWorld}
          fallback={fallbackArt}
        />

        <BackPill
          label={copy.unitMap.backToIsland}
          onClick={() => router.push("/home")}
        />

        {/* 단원 이름 */}
        <div className="absolute top-4 left-1/2 flex -translate-x-1/2 items-center gap-2.5 rounded-full border-2 border-wood-light bg-paper px-5 py-2 shadow-[0px_4px_10px_0px_#4a332626]">
          <h1 className="font-display text-xl whitespace-nowrap text-ink">
            {unitMap.title}
          </h1>
          <span className="rounded-full bg-meadow px-3 py-1 text-xs whitespace-nowrap text-leaf-dark">
            {copy.unitMap.bloomCount(bloomed)}/{unitMap.nodes.length}
          </span>
        </div>

        {/* 꽃 단계 안내 */}
        <ul className="absolute top-[68px] left-5 flex gap-1.5 rounded-[18px] border-2 border-wood-light bg-paper p-2.5 shadow-[0px_4px_10px_0px_#4a332626]">
          {BLOOM_ORDER.map((b) => (
            <li key={b} className="flex flex-col items-center">
              <Image src={LEGEND_ICON[b]} alt="" width={28} height={28} />
              <span className="text-[10px] text-ink-soft">
                {copy.unitMap.legendLabels[b]}
              </span>
            </li>
          ))}
        </ul>

        {/* 연습 말뚝 */}
        <button
          type="button"
          onClick={() => pick("practice")}
          aria-label={copy.unitMap.practiceNode}
          className="absolute h-[58px] w-14"
          style={{ left: SIGN_LAYOUT[0].x, top: SIGN_LAYOUT[0].y }}
        >
          <Image
            src={
              unitMap.practiceDone
                ? "/images/map/sign-done.svg"
                : "/images/map/sign-upcoming.svg"
            }
            alt=""
            width={56}
            height={58}
          />
          <span className="absolute inset-x-0 top-2 text-center font-display text-[15px] text-ink">
            {copy.unitMap.practiceNode}
          </span>
        </button>
        {unitMap.practiceDone ? (
          <span
            className="pointer-events-none absolute rounded-full bg-paper px-3 py-1 text-[11px] whitespace-nowrap text-leaf-dark"
            style={{ left: SIGN_LAYOUT[0].x - 5, top: SIGN_LAYOUT[0].y + 62 }}
          >
            {copy.unitMap.practiceDone}
          </span>
        ) : null}

        {/* 차시 말뚝과 꽃 */}
        {unitMap.nodes.map((node) => {
          const sign = signPoint(node.order);
          const isToday = node.lessonId === todayId;
          const signImage = isToday
            ? "/images/map/sign-today.svg"
            : node.bloom === "none"
              ? "/images/map/sign-upcoming.svg"
              : "/images/map/sign-done.svg";
          return (
            <div key={node.lessonId}>
              <button
                type="button"
                onClick={() => pick(node)}
                aria-label={copy.unitMap.lessonTitle(
                  node.order,
                  lessonName(node.title),
                )}
                className="absolute h-[58px] w-14"
                style={{ left: sign.x, top: sign.y }}
              >
                <Image src={signImage} alt="" width={56} height={58} />
                <span className="absolute inset-x-0 top-1 text-center font-display text-xl text-ink">
                  {node.order}
                </span>
              </button>
            </div>
          );
        })}

        {/* 내 학생: 오늘 수업 말뚝 옆 야외 책상에서 기다림 */}
        {todaySign ? (
          <>
            <span
              className="absolute rounded-2xl border-2 border-wood-light bg-paper px-3 py-1.5 text-[13px] whitespace-nowrap text-ink shadow-[0px_3px_6px_0px_#4a332626]"
              style={{ left: todaySign.x - 196, top: todaySign.y - 112 }}
            >
              {copy.unitMap.studentGreeting}
            </span>
          </>
        ) : null}

        {/* 차시 카드 */}
        {selectedId === "practice" ? (
          <section className="absolute right-5 bottom-5 flex w-[348px] flex-col gap-2.5 rounded-[22px] border-2 border-wood-light bg-paper p-5 shadow-[0px_10px_24px_0px_#4a332638]">
            <h2 className="font-display text-[22px] text-ink">
              {copy.unitMap.practiceNode}
            </h2>
            <div className="flex justify-end">
              <Button onClick={() => router.push("/tutorial")}>
                {copy.unitMap.retryPractice}
              </Button>
            </div>
          </section>
        ) : selectedNode ? (
          <section className="absolute right-5 bottom-5 flex w-[348px] flex-col gap-2.5 rounded-[22px] border-2 border-wood-light bg-paper p-5 shadow-[0px_10px_24px_0px_#4a332638]">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-[22px] whitespace-nowrap text-ink">
                {copy.unitMap.lessonTitle(
                  selectedNode.order,
                  lessonName(selectedNode.title),
                )}
              </h2>
              <span
                className={`rounded-full px-3 py-1 text-xs whitespace-nowrap text-ink ${
                  selectedNode.lessonId === todayId ? "bg-sun" : "bg-cream"
                }`}
              >
                {selectedNode.lessonId === todayId
                  ? copy.unitMap.todayBadge
                  : copy.unitMap.bloomLabels[selectedNode.bloom]}
              </span>
            </div>
            {lesson ? (
              <p className="text-sm text-ink-soft">
                {copy.unitMap.question(lesson.todayQuestion)}
              </p>
            ) : null}
            {selectedNode.nextQuizDate ? (
              <p className="text-sm text-ink-soft">
                {copy.unitMap.nextQuizDate(selectedNode.nextQuizDate)}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              {selectedNode.bloom === "none" ? (
                <Button
                  className="px-4 whitespace-nowrap"
                  disabled={creating}
                  onClick={() => handleStartLesson(selectedNode.lessonId)}
                >
                  {copy.unitMap.startLesson}
                </Button>
              ) : (
                <>
                  <Button
                    variant="secondary"
                    className="px-4 whitespace-nowrap"
                    onClick={() => router.push("/boards")}
                  >
                    {copy.unitMap.viewBoard}
                  </Button>
                  {selectedNode.dueQuizId ? (
                    <Button
                      className="px-4 whitespace-nowrap"
                      onClick={() => router.push(`/quiz/${selectedNode.dueQuizId}`)}
                    >
                      {copy.unitMap.takeQuiz}
                    </Button>
                  ) : null}
                </>
              )}
            </div>
          </section>
        ) : null}
      </div>
    </Stage>
  );
}
