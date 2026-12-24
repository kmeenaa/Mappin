"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { tutorialLines } from "@/content/guide";
import type { TutorialLesson } from "@/lib/types";
import { Stage } from "@/components/ui/Stage";
import { StageBackdrop } from "@/components/ui/StageBackdrop";
import { Icon } from "@/components/ui/Icon";
import { FlowCards } from "@/components/tutorial/FlowCards";
import { ReadOnlyBoardFrame } from "@/components/board/ReadOnlyBoardFrame";
import { toBoard } from "@/lib/rules/tutorialBoard";
import { TutorialBoard, type BoardView } from "@/components/tutorial/TutorialBoard";
import { TutorialChrome } from "@/components/tutorial/TutorialChrome";
import { TutorialDrawer, TutorialSummary } from "@/components/tutorial/TutorialDrawer";
import { TutorialNote } from "@/components/tutorial/TutorialNote";
import { STUDENT_SEAT, StudentWorld } from "@/components/world/StudentWorld";
import { TutorialOwl } from "@/components/world/TutorialOwl";

// 지금 만든 장면: TU0 시작, TU1 수업 흐름, TU2 노트 낱말 쓰기, TU3 준비 완료, TU4 칠판 놓기와 잇기, TU5 도움받기, TU6 묶기와 메모, TU7 판서 정리, TU8 설명하기 예시, TU9 마무리.
const STEP_PHASE = [0, 0, 1, 1, 2, 2, 2, 2, 3, 4]; // 장면 → 진행 단계(시작, 노트, 칠판, 설명, 마무리)
const LAST_STEP = STEP_PHASE.length - 1;
const TYPE_MS = 200; // 낱말을 한 자씩 쓰는 간격
const BAR_AFTER_TYPING_MS = 1500; // 입력이 멈추고 이만큼 뒤에 바가 한꺼번에 오른다
const RATIO_AFTER_FIRST_WORDS = 0.6;
const PLACE_MS = 600; // 카드를 한 장 놓는 간격

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

type NoteState = { cards: string[]; typing: string; ratio: number; ready: boolean };

// 장면이 끝났을 때의 모습. 움직임을 줄인 설정이면 이 모습을 바로 보여준다.
function endState(step: 2 | 3, lesson: TutorialLesson): NoteState {
  if (step === 2) return { cards: lesson.cards.slice(0, 2), typing: lesson.typingWord, ratio: RATIO_AFTER_FIRST_WORDS, ready: false };
  return { cards: lesson.cards, typing: "", ratio: 1, ready: true };
}

function startState(step: 2 | 3, lesson: TutorialLesson): NoteState {
  if (step === 2) return { cards: [], typing: "", ratio: 0, ready: false };
  return endState(2, lesson);
}

// 낱말을 한 자씩 쓰고(엔터) 카드로 만드는 장면을 시간표로 만든다. [시각(ms), 상태를 바꾸는 함수]
function buildScript(step: 2 | 3, lesson: TutorialLesson): [number, (s: NoteState) => NoteState][] {
  const script: [number, (s: NoteState) => NoteState][] = [];
  let t = 500;
  const typeWord = (word: string, makeCard: boolean) => {
    Array.from(word).forEach((_, i) => {
      const part = Array.from(word).slice(0, i + 1).join("");
      script.push([t, (s) => ({ ...s, typing: part })]);
      t += TYPE_MS;
    });
    if (makeCard) {
      t += 250;
      script.push([t, (s) => ({ ...s, typing: "", cards: [...s.cards, word] })]);
      t += 400;
    }
  };

  if (step === 2) {
    typeWord(lesson.cards[0], true);
    typeWord(lesson.cards[1], true);
    typeWord(lesson.typingWord, false); // 쓰다 멈춘 모습으로 끝난다
    script.push([t + BAR_AFTER_TYPING_MS, (s) => ({ ...s, ratio: RATIO_AFTER_FIRST_WORDS })]);
    return script;
  }

  lesson.cards.slice(2).forEach((word) => typeWord(word, true));
  script.push([t + BAR_AFTER_TYPING_MS, (s) => ({ ...s, ratio: 1, ready: true })]);
  return script;
}

// 노트 장면. 장면이 바뀌거나 다시 보기를 누르면 key가 바뀌어 처음부터 다시 시작한다.
function NoteScene({ step, lesson }: { step: 2 | 3; lesson: TutorialLesson }) {
  const [note, setNote] = useState<NoteState>(() => (prefersReducedMotion() ? endState(step, lesson) : startState(step, lesson)));

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const timers = buildScript(step, lesson).map(([at, change]) => window.setTimeout(() => setNote(change), at));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [step, lesson]);

  return <TutorialNote lesson={lesson} cards={note.cards} typing={note.typing} ratio={note.ratio} ready={note.ready} />;
}

type BoardScript = { view: BoardView; remaining: string[]; lit: number; ready: boolean };
type BoardStep = 4 | 5 | 6 | 7;

const EMPTY_VIEW: BoardView = { cards: [], links: {}, box: false, memo: false, highlightLink: null, mode: "link", notice: false };

// 칠판 장면이 끝났을 때의 모습. 다음 장면은 이 모습에서 이어서 시작한다.
function boardEnd(step: BoardStep, lesson: TutorialLesson): BoardScript {
  const { board } = lesson;
  const stageOf = (n: number) => board.cards.filter((c) => c.stage <= n).map((c) => c.text);
  const linksOf = (n: number) => Object.fromEntries(board.links.map((l, i) => [i, l.stage <= n ? "labeled" : "hidden"] as const));
  const upTo = step >= 5 ? 5 : 4;
  const placed = stageOf(upTo);
  return {
    view: {
      cards: placed,
      links: linksOf(upTo),
      box: step >= 6,
      memo: step >= 6,
      highlightLink: null,
      mode: step === 6 ? "group" : step === 7 ? "move" : "link",
      notice: step === 4,
    },
    remaining: lesson.cards.filter((c) => !placed.includes(c)),
    lit: step === 7 ? 3 : 0,
    ready: step === 7,
  };
}

function boardStart(step: BoardStep, lesson: TutorialLesson): BoardScript {
  if (step === 4) return { view: EMPTY_VIEW, remaining: lesson.cards, lit: 0, ready: false };
  const previous = boardEnd((step - 1) as BoardStep, lesson);
  return { ...previous, view: { ...previous.view, notice: false }, lit: 0, ready: false };
}

// 칠판 장면의 시간표. [시각(ms), 상태를 바꾸는 함수]
function boardScript(step: BoardStep, lesson: TutorialLesson): [number, (s: BoardScript) => BoardScript][] {
  const { board } = lesson;
  const script: [number, (s: BoardScript) => BoardScript][] = [];
  const place = (text: string) => (s: BoardScript): BoardScript => ({
    ...s,
    view: { ...s.view, cards: [...s.view.cards, text] },
    remaining: s.remaining.filter((c) => c !== text),
  });
  const setLink = (i: number, mode: "line" | "labeled") => (s: BoardScript): BoardScript => ({ ...s, view: { ...s.view, links: { ...s.view.links, [i]: mode } } });
  let t = 500;

  if (step === 4 || step === 5) {
    board.cards.filter((c) => c.stage === step).forEach((c) => {
      script.push([t, place(c.text)]);
      t += PLACE_MS;
    });
    if (step === 5) {
      t += 400;
      t += 1400;
    }
    board.links.forEach((link, i) => {
      if (link.stage !== step) return;
      t += 400;
      script.push([t, setLink(i, "line")]);
      t += 500;
      script.push([t, setLink(i, "labeled")]);
      // 교장선생님 도움(TU5): 새로 이은 선과 두 카드를 노란 점선으로 짚는다
      if (step === 5) script.push([t + 100, (s) => ({ ...s, view: { ...s.view, highlightLink: i } })]);
    });
    if (step === 4) script.push([t + 500, (s) => ({ ...s, view: { ...s.view, notice: true } })]);
    return script;
  }

  if (step === 6) {
    script.push([600, (s) => ({ ...s, view: { ...s.view, box: true } })]);
    script.push([2000, (s) => ({ ...s, view: { ...s.view, memo: true } })]);
    return script;
  }

  script.push([700, (s) => ({ ...s, lit: 1, view: { ...s.view, highlightLink: 0 } })]);
  script.push([1900, (s) => ({ ...s, lit: 2, view: { ...s.view, highlightLink: null, mode: "group" } })]);
  script.push([3100, (s) => ({ ...s, lit: 3, view: { ...s.view, mode: "move" } })]);
  script.push([4300, (s) => ({ ...s, ready: true })]);
  return script;
}

// 칠판 장면(TU4~TU7). 장면이 바뀌거나 다시 보기를 누르면 key가 바뀌어 처음부터 다시 시작한다.
function BoardScene({ step, lesson }: { step: BoardStep; lesson: TutorialLesson }) {
  const [scene, setScene] = useState<BoardScript>(() => (prefersReducedMotion() ? boardEnd(step, lesson) : boardStart(step, lesson)));

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const timers = boardScript(step, lesson).map(([at, change]) => window.setTimeout(() => setScene(change), at));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [step, lesson]);

  return (
    <>
      <TutorialBoard lesson={lesson} view={scene.view}>
        {step === 7 ? <TutorialSummary lit={scene.lit} ready={scene.ready} /> : <TutorialDrawer remaining={scene.remaining} ratio={RATIO_AFTER_FIRST_WORDS} />}
      </TutorialBoard>
    </>
  );
}

// TU8: 설명하기(C3)와 같은 모습. 판서는 고칠 수 없는 칠판 틀에, 학생은 의자에 앉아 듣는다. 보기만 한다.
function ExplainScene({ lesson }: { lesson: TutorialLesson }) {
  const board = useMemo(
    () => toBoard(lesson.board, { cards: lesson.board.cards.map((c) => c.text), links: Object.fromEntries(lesson.board.links.map((_, i) => [i, "labeled"] as const)), box: true, memo: true }),
    [lesson.board],
  );
  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-10">
        <ReadOnlyBoardFrame board={board}>
          <span className="absolute top-[104px] right-[464px] rounded-full bg-cream px-3 py-1 text-sm whitespace-nowrap text-ink-soft">{copy.explain.readOnlyChip}</span>
          <span className="absolute top-[96px] right-[412px] flex h-11 w-11 items-center justify-center rounded-full border-2 border-wood-dark bg-paper text-wood-dark">
            <Icon name="pencil" />
          </span>
        </ReadOnlyBoardFrame>
      </div>
      <StudentWorld feet={STUDENT_SEAT} action="sit-idle" raiseHand={false} />
    </>
  );
}

// TU9: 교장선생님이 하늘에서 마지막 인사를 한다.
function FinaleScene() {
  return (
    <>
      <div className="tutorial-motion absolute top-[110px] left-[416px] z-10" style={{ animation: "owl-fly-in 1.2s ease-out both" }}>
        <TutorialOwl size={192} fallback={<Image src="/images/guide-sun.svg" alt="" width={120} height={120} />} />
      </div>
      <p className="absolute top-[450px] left-[379px] z-10 flex h-[54px] w-[266px] items-center justify-center rounded-full border-2 border-wood-light bg-paper font-display text-[22px] text-ink shadow-[0_6px_14px_rgba(74,51,38,0.18)]">
        {copy.tutorial.finaleChip}
      </p>
    </>
  );
}

// TU0: 학생이 야외 책상에 앉아 있고, 교장선생님이 등불을 들고 날아와 앉는다.
function StartScene() {
  const [greeting, setGreeting] = useState(prefersReducedMotion());

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const on = window.setTimeout(() => setGreeting(true), 1400);
    const off = window.setTimeout(() => setGreeting(false), 4200);
    return () => {
      window.clearTimeout(on);
      window.clearTimeout(off);
    };
  }, []);

  return (
    <>
      <StudentWorld feet={{ x: 420, y: 505 }} action="sit-idle" raiseHand={greeting} scale={0.85} />
      <div
        className="tutorial-motion absolute top-[170px] left-[600px] z-10"
        style={{ animation: "owl-fly-in 1.4s ease-out both" }}
      >
        <TutorialOwl size={170} fallback={<Image src="/images/guide-sun.svg" alt="" width={120} height={120} />} />
      </div>
      {greeting ? (
        <p
          className="tutorial-motion absolute top-[150px] left-[260px] z-10 rounded-[18px] border-2 border-wood-light bg-paper px-4 py-2.5 text-[16px] text-ink shadow-[0_6px_14px_rgba(74,51,38,0.18)]"
          style={{ animation: "tutorial-pop 0.35s both ease-out" }}
        >
          {copy.tutorial.studentHello}
        </p>
      ) : null}
      <p
        className="absolute top-[540px] left-[365px] z-10 flex w-[294px] items-center justify-center gap-1.5 rounded-full bg-sun px-3.5 py-1.5 text-[14px] text-ink shadow-[0_4px_10px_rgba(74,51,38,0.15)]"
      >
        <Icon name="bulb" />
        {copy.tutorial.studentRule}
      </p>
    </>
  );
}

// 튜토리얼(첫 오늘 할 일, docs/screens.md A9). 교장선생님이 먼저 해 보이는 시연이고, 아이는 보기만 하고 "다음"으로 넘긴다.
export default function TutorialPage() {
  const router = useRouter();
  const [childId, setChildId] = useState<string | null>(null);
  const [lesson, setLesson] = useState<TutorialLesson | null>(null);
  const [step, setStep] = useState(0);
  const [replay, setReplay] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const id = await api.getCurrentChildId();
      if (!id) {
        router.replace("/profiles");
        return;
      }
      // 가르칠 학생을 고르지 않았다면 먼저 A10으로 보낸다.
      const child = (await api.getChildren()).find((c) => c.id === id);
      if (!child?.student) {
        router.replace("/student/new");
        return;
      }
      const tutorial = await api.getTutorialLesson();
      if (cancelled) return;
      setChildId(id);
      setLesson(tutorial);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  // 끝까지 봤거나 건너뛰면 본 것으로 저장하고 홈으로 간다. 오늘 할 일 카드는 다음 상황으로 바뀐다.
  async function finish(destination: "home" | "firstLesson" = "home") {
    if (!childId) return;
    await api.markPracticeDone(childId);
    if (destination === "firstLesson") {
      const units = await api.getUnits();
      const open = units.find((u) => u.ready);
      router.replace(open ? `/units/${open.id}` : "/home");
      return;
    }
    router.replace("/home");
  }

  function handleNext() {
    if (step >= LAST_STEP) {
      void finish("firstLesson");
      return;
    }
    setStep((s) => s + 1);
    setReplay(0);
  }

  if (!childId || !lesson) return null;

  return (
    <Stage>
      <StageBackdrop variant="pattern" />
      {step === 0 ? <StartScene key={`start-${replay}`} /> : null}
      {step === 1 ? <FlowCards key={`flow-${replay}`} /> : null}
      {step === 2 || step === 3 ? <NoteScene key={`note-${step}-${replay}`} step={step} lesson={lesson} /> : null}
      {step >= 4 && step <= 7 ? <BoardScene key={`board-${step}-${replay}`} step={step as BoardStep} lesson={lesson} /> : null}
      {step === 8 ? <ExplainScene key={`explain-${replay}`} lesson={lesson} /> : null}
      {step === 9 ? <FinaleScene key={`finale-${replay}`} /> : null}

      <TutorialChrome
        phase={STEP_PHASE[step]}
        line={tutorialLines[step]}
        lineKey={`${step}-${replay}`}
        guideHint={step === 5}
        tag={step === 8 ? copy.tutorial.owlTagExample : undefined}
        inputDemo={step === 8}
        nextLabel={step === LAST_STEP ? copy.tutorial.startFirst : undefined}
        onSkip={() => void finish()}
        onReplay={() => setReplay((r) => r + 1)}
        onNext={handleNext}
      />
    </Stage>
  );
}
