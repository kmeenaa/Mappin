"use client";

import { use, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Icon } from "@/components/ui/Icon";
import type { Card, LessonPublic, LineDirection } from "@/lib/types";
import { useBoardStore, type BoardMode } from "@/stores/boardStore";
import { SessionShell } from "@/components/session/SessionShell";
import { Button } from "@/components/ui/Button";
import { BoardFrame } from "@/components/board/BoardFrame";
import { Guide } from "@/components/session/Guide";
import { BoardCanvas, type BoardCanvasHandle } from "@/components/board/BoardCanvas";
import { CardInput } from "@/components/board/CardInput";
import { UnplacedCardList } from "@/components/board/UnplacedCardList";
import { Toolbar } from "@/components/board/Toolbar";
import { CardEditSheet } from "@/components/board/CardEditSheet";
import { BoxNameSheet } from "@/components/board/BoxNameSheet";
import { LinkLabelSheet } from "@/components/board/LinkLabelSheet";
import { TutorialOwl } from "@/components/world/TutorialOwl";
import { routeForStep } from "@/lib/rules/sessionRoutes";

function nextFreePosition(placedCount: number): { x: number; y: number } {
  // 칠판 면(648x500)에 한 줄 4장씩, 카드가 서로 겹치지 않게 놓는다.
  const column = placedCount % 4;
  const row = Math.floor(placedCount / 4);
  return { x: 40 + column * 150, y: 50 + row * 100 };
}

export default function BoardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: sessionId } = use(params);
  const router = useRouter();
  // 틀린 문제를 설명하다가 판서를 고치러 온 경우: 고치고 나면 그 문제로 돌아간다.
  // 쪽지시험(D4)은 ?quiz=, 확인 문제(C5)는 ?from=check로 온다.
  const searchParams = useSearchParams();
  const returnQuizId = searchParams.get("quiz");
  const returnItemId = searchParams.get("item");
  const fromCheck = searchParams.get("from") === "check";

  const [lesson, setLesson] = useState<LessonPublic | null>(null);
  const [ready, setReady] = useState(false);
  const [editingCard, setEditingCard] = useState<Card | null>(null);
  // 상자 이름 창: 새로 묶을 때(new)와 이미 만든 상자의 이름표를 눌렀을 때(rename)
  const [boxSheet, setBoxSheet] = useState<{ kind: "new" } | { kind: "rename"; boxId: string; name: string } | null>(null);
  const [linkSheet, setLinkSheet] = useState<{ lineId: string; initialLabel: string; initialDirection: LineDirection } | null>(null);
  const [showCoverageOverlay, setShowCoverageOverlay] = useState(false);
  // 안내가 뜬 횟수. 1번째는 키워드 더 찾기, 2번째는 떠올리기 질문, 3번째는 교과서 쪽수 (노트에 다녀와도 이어짐)
  const [coverageShown, setCoverageShown] = useState(() => {
    if (typeof window === "undefined") return 0;
    return Number(window.sessionStorage.getItem(`mappin:coverageShown:${sessionId}`) ?? 0);
  });
  const canvasRef = useRef<BoardCanvasHandle>(null);

  const hydrate = useBoardStore((state) => state.hydrate);
  const board = useBoardStore((state) => state.board);
  const unplacedCards = useBoardStore((state) => state.unplacedCards);
  const step = useBoardStore((state) => state.step);
  const saveStatus = useBoardStore((state) => state.saveStatus);
  const mode = useBoardStore((state) => state.mode);
  const groupSelection = useBoardStore((state) => state.groupSelection);
  const linkFrom = useBoardStore((state) => state.linkFrom);
  const past = useBoardStore((state) => state.past);
  const coverage = useBoardStore((state) => state.coverage);
  const addCard = useBoardStore((state) => state.addCard);
  const updateCardText = useBoardStore((state) => state.updateCardText);
  const deleteCard = useBoardStore((state) => state.deleteCard);
  const setCardMemo = useBoardStore((state) => state.setCardMemo);
  const removeFromBoard = useBoardStore((state) => state.removeFromBoard);
  const placeCard = useBoardStore((state) => state.placeCard);
  const moveCard = useBoardStore((state) => state.moveCard);
  const setMode = useBoardStore((state) => state.setMode);
  const setGroupSelection = useBoardStore((state) => state.setGroupSelection);
  const createBox = useBoardStore((state) => state.createBox);
  const renameBox = useBoardStore((state) => state.renameBox);
  const deleteBox = useBoardStore((state) => state.deleteBox);
  const startOrCompleteLink = useBoardStore((state) => state.startOrCompleteLink);
  const setLinkLabel = useBoardStore((state) => state.setLinkLabel);
  const deleteLink = useBoardStore((state) => state.deleteLink);
  const undo = useBoardStore((state) => state.undo);
  const redo = useBoardStore((state) => state.redo);
  const future = useBoardStore((state) => state.future);
  const pressGuide = useBoardStore((state) => state.pressGuide);
  const goToStep = useBoardStore((state) => state.goToStep);
  const retrySave = useBoardStore((state) => state.retrySave);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [session, lessons] = await Promise.all([api.getSession(sessionId), api.getLessons()]);
      if (cancelled) return;
      hydrate(session);
      setLesson(lessons.find((l) => l.id === session.lessonId) ?? null);
      setReady(true);
      if (session.step === "keywords") {
        router.replace(routeForStep("keywords", sessionId));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, hydrate, router]);

  const hasLine = board.lines.length >= 1;
  const coveragePassed = coverage?.passed ?? false;

  async function handleProceed() {
    if (returnQuizId || fromCheck) {
      // 수업 단계는 그대로 두고 고친 판서만 저장한 뒤, 풀던 문제로 돌아간다.
      await retrySave();
      // 저장하지 못했으면 고친 판서가 사라지지 않게 이 화면에 남는다.
      if (useBoardStore.getState().saveStatus === "error") return;
      const back = returnQuizId ? `/quiz/${returnQuizId}/reteach` : `/session/${sessionId}/check`;
      router.push(`${back}${returnItemId ? `?item=${returnItemId}` : ""}`);
      return;
    }
    if (!coveragePassed && coverage) {
      const next = coverageShown + 1;
      setCoverageShown(next);
      window.sessionStorage.setItem(`mappin:coverageShown:${sessionId}`, String(next));
      setShowCoverageOverlay(true);
      return;
    }
    await goToStep("explain");
    router.push(routeForStep("explain", sessionId));
  }

  function handleLeave() {
    router.push("/home");
  }

  const coverageStep = Math.min(Math.max(coverageShown, 1), 3);
  const coverageHint =
    coverageStep === 2
      ? (lesson?.recallQuestions[0] ?? null)
      : coverageStep === 3 && lesson?.pageRange
        ? copy.board.coveragePageHint(lesson.pageRange)
        : null;

  const nextReason = !hasLine
    ? copy.board.nextDisabledReason
    : !coveragePassed && coverage
      ? copy.board.coverageShortTitle
      : undefined;

  return (
    <SessionShell
      layout="stage"
      currentStep={step}
      saveStatus={saveStatus}
      onExit={handleLeave}
      guideSlot={
        ready ? (
          <Guide getLine={pressGuide} activitySignal={`${board.cards.length}-${board.boxes.length}-${board.lines.length}`} />
        ) : null
      }
    >
      {ready ? (
        <>
          {/* 오늘의 질문 (왼쪽 위 초록 알약) */}
          <div className="absolute left-[130px] top-4 z-20 rounded-full bg-leaf-dark px-[18px] py-2 text-[15px] whitespace-nowrap text-paper shadow-[0_4px_10px_rgba(74,51,38,0.15)]">
            {lesson?.todayQuestion}
          </div>

          <BoardFrame>
            <BoardCanvas
              ref={canvasRef}
              board={board}
              mode={mode}
              groupSelection={groupSelection}
              linkFrom={linkFrom}
              onCardTap={(card) => setEditingCard(card)}
              onCardMove={(cardId, x, y) => moveCard(cardId, x, y)}
              onGroupSelectionChange={setGroupSelection}
              onLinkCardTap={(cardId) => {
                const result = startOrCompleteLink(cardId);
                if (result.kind === "duplicate" && result.lineId) {
                  // 이미 이은 두 카드는 또 잇지 않고, 그 선의 말과 방향을 고치는 창을 연다.
                  const existing = board.lines.find((l) => l.id === result.lineId);
                  setLinkSheet({ lineId: result.lineId, initialLabel: existing?.label ?? "", initialDirection: existing?.direction ?? "forward" });
                  return;
                }
                if (result.kind === "needsLabel" && result.lineId) {
                  setLinkSheet({ lineId: result.lineId, initialLabel: "", initialDirection: "forward" });
                }
              }}
              onLinkTap={(lineId) => {
                // 지우기 도구를 켠 채 누르면 선이 지워지고, 아니면 말과 화살표 방향을 고치는 창이 열린다.
                if (mode === "erase") {
                  deleteLink(lineId);
                  return;
                }
                const line = board.lines.find((l) => l.id === lineId);
                setLinkSheet({ lineId, initialLabel: line?.label ?? "", initialDirection: line?.direction ?? "forward" });
              }}
              onBoxTap={(boxId) => {
                if (mode === "erase") {
                  deleteBox(boxId);
                  return;
                }
                const box = board.boxes.find((b) => b.id === boxId);
                if (box) setBoxSheet({ kind: "rename", boxId, name: box.name });
              }}
              onGroupLassoEnd={(cardIds) => {
                // 올가미를 놓으면 바로 상자 이름 창이 열린다.
                setGroupSelection(cardIds);
                setBoxSheet({ kind: "new" });
              }}
            />
          </BoardFrame>

          {/* 왼쪽 도구 모음 + 전체 보기 */}
          <Toolbar
            mode={mode}
            onModeChange={(next: BoardMode) => setMode(next)}
            onUndo={undo}
            canUndo={past.length > 0}
            onRedo={redo}
            canRedo={future.length > 0}
            onFitView={() => canvasRef.current?.fitView()}
            onZoomIn={() => canvasRef.current?.zoomIn()}
            onZoomOut={() => canvasRef.current?.zoomOut()}
            onZoomReset={() => canvasRef.current?.resetZoom()}
          />

          {/* 오른쪽 카드 서랍 (시안 C2) */}
          <aside className="absolute right-5 top-[72px] flex h-[480px] w-[212px] flex-col gap-3 overflow-hidden rounded-[28px] border-2 border-wood-light bg-paper p-4 shadow-[0_10px_24px_rgba(74,51,38,0.22)]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-[20px] text-ink">{copy.board.drawerTitle}</h2>
              <button
                type="button"
                disabled={unplacedCards.length === 0}
                onClick={() => {
                  // 서랍의 카드를 순서대로 칠판의 빈 자리에 놓는다
                  unplacedCards.forEach((card, i) => {
                    const { x, y } = nextFreePosition(board.cards.length + i);
                    placeCard(card.id, x, y);
                  });
                }}
                className="shrink-0 rounded-full border-2 border-wood-light bg-cream px-2.5 py-0.5 text-[13px] text-ink transition hover:brightness-95 disabled:opacity-40"
              >
                {copy.board.placeAll}
              </button>
            </div>
            <p className="text-[13px] text-ink-soft">{copy.board.unplacedTitle}</p>
            {/* 카드가 많아도 새 카드 입력칸은 서랍 맨 아래에 고정하고, 카드 목록만 스크롤한다 */}
            <div className="min-h-0 flex-1 overflow-y-auto">
              <UnplacedCardList
                cards={unplacedCards}
                onPlace={(cardId) => {
                  const { x, y } = nextFreePosition(board.cards.length);
                  placeCard(cardId, x, y);
                }}
              />
            </div>
            <div className="shrink-0">
              <CardInput label={copy.board.inputPlaceholder} placeholder={copy.board.inputPlaceholder} onAdd={addCard} variant="drawer" />
            </div>
          </aside>

          {/* 설명하러 가기 (시안 C2: 오른쪽 아래) */}
          <div className="absolute right-8 bottom-8 z-20 flex items-center">
            <Button onClick={handleProceed} disabled={!returnQuizId && !hasLine} className="h-[55px]">
              {returnQuizId ? copy.board.backToQuiz : copy.board.next}
            </Button>
          </div>
          {!hasLine && nextReason ? (
            <span role="status" className="absolute right-[200px] bottom-[42px] z-20 w-[196px] text-right text-[13px] text-ink-soft">
              {nextReason}
            </span>
          ) : null}

          {/* 핵심 단어 부족 안내 (Figma C2-1). 어떤 단어가 빠졌는지는 알려주지 않는다 */}
          {showCoverageOverlay && coverage ? (
            <>
              <div className="absolute -inset-[200vmax] z-40 bg-ink/45" />
              <div
                role="dialog"
                aria-label={copy.board.coverageShortTitle}
                className="absolute top-[214px] left-[232px] z-50 flex w-[560px] flex-col items-center gap-4 rounded-3xl bg-paper p-8"
              >
                <div className="flex flex-col items-center gap-1">
                  <TutorialOwl size={80} fallback={<Image src="/images/guide-sun.svg" alt="" width={64} height={64} />} />
                  <span className="text-[13px] text-wood-dark">{copy.guide.label}</span>
                </div>
                <h2 className="w-[496px] text-center font-display text-2xl text-ink">
                  {copy.board.coverageShortTitle}
                </h2>
                {coverageHint ? (
                  <p className="w-[496px] text-center text-sm text-ink-soft">{coverageHint}</p>
                ) : null}
                <div className="flex items-center gap-3">
                  <Button variant="secondary" className="h-[59px]" onClick={() => setShowCoverageOverlay(false)}>
                    <Icon name="pencil" className="mr-2" />
                    {copy.board.coverageContinue}
                  </Button>
                  <Button
                    className="h-[55px]"
                    onClick={() => {
                      setShowCoverageOverlay(false);
                      router.push(routeForStep("keywords", sessionId));
                    }}
                  >
                    <Icon name="notebook" className="mr-2" />
                    {copy.board.coverageGoToNote}
                  </Button>
                </div>
                {process.env.NODE_ENV !== "production" ? (
                  <button
                    type="button"
                    onClick={async () => {
                      setShowCoverageOverlay(false);
                      await goToStep("explain");
                      router.push(routeForStep("explain", sessionId));
                    }}
                    className="text-xs text-ink-soft underline"
                  >
                    {copy.board.devSkipCoverage}
                  </button>
                ) : null}
              </div>
            </>
          ) : null}
        </>
      ) : null}

      <CardEditSheet
        key={`card-${editingCard?.id ?? "closed"}`}
        card={editingCard}
        onClose={() => setEditingCard(null)}
        onSaveText={(text) => editingCard && updateCardText(editingCard.id, text)}
        onDelete={() => editingCard && deleteCard(editingCard.id)}
        showMemo
        onSaveMemo={(memo) => editingCard && setCardMemo(editingCard.id, memo)}
        onRemoveFromBoard={() => editingCard && removeFromBoard(editingCard.id)}
      />

      <BoxNameSheet
        key={boxSheet?.kind === "rename" ? `box-${boxSheet.boxId}` : boxSheet ? "box-new" : "box-closed"}
        open={boxSheet !== null}
        initialName={boxSheet?.kind === "rename" ? boxSheet.name : ""}
        onClose={() => {
          setGroupSelection([]);
          setBoxSheet(null);
        }}
        onConfirm={(name) => {
          if (boxSheet?.kind === "rename") renameBox(boxSheet.boxId, name);
          else createBox(name);
          setBoxSheet(null);
        }}
      />

      <LinkLabelSheet
        key={`link-${linkSheet?.lineId ?? "closed"}`}
        open={Boolean(linkSheet)}
        initialLabel={linkSheet?.initialLabel ?? ""}
        initialDirection={linkSheet?.initialDirection}
        onClose={() => setLinkSheet(null)}
        onSave={(label, direction) => linkSheet && setLinkLabel(linkSheet.lineId, label, direction)}
        onDelete={() => linkSheet && deleteLink(linkSheet.lineId)}
      />
    </SessionShell>
  );
}
