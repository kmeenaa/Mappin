"use client";

import { use, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import type { LessonPublic } from "@/lib/types";
import { useBoardStore } from "@/stores/boardStore";
import { SessionShell } from "@/components/session/SessionShell";
import { Guide } from "@/components/session/Guide";
import { NoteBook, NOTE_CARD_CLASS } from "@/components/session/NoteBook";
import { CardInput } from "@/components/board/CardInput";
import { CardEditSheet } from "@/components/board/CardEditSheet";
import type { Card } from "@/lib/types";
import { routeForStep } from "@/lib/rules/sessionRoutes";
import { findSpacingDuplicate } from "@/lib/rules/cardDuplicate";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { ReadyBar } from "@/components/tutorial/ReadyBar";
import { readyRatio } from "@/lib/rules/readyRatio";

export default function KeywordsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: sessionId } = use(params);
  const router = useRouter();
  const [lesson, setLesson] = useState<LessonPublic | null>(null);
  const [ready, setReady] = useState(false);
  const [editingCard, setEditingCard] = useState<Card | null>(null);
  const [pendingDuplicate, setPendingDuplicate] = useState<{ text: string; existing: Card } | null>(null);
  const recallIndexRef = useRef(0);

  const hydrate = useBoardStore((state) => state.hydrate);
  const board = useBoardStore((state) => state.board);
  const unplacedCards = useBoardStore((state) => state.unplacedCards);
  const saveStatus = useBoardStore((state) => state.saveStatus);
  const addCard = useBoardStore((state) => state.addCard);
  const updateCardText = useBoardStore((state) => state.updateCardText);
  const deleteCard = useBoardStore((state) => state.deleteCard);
  const goToStep = useBoardStore((state) => state.goToStep);
  const coverage = useBoardStore((state) => state.coverage);
  const retrySave = useBoardStore((state) => state.retrySave);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [session, lessons] = await Promise.all([api.getSession(sessionId), api.getLessons()]);
      if (cancelled) return;
      hydrate(session);
      setLesson(lessons.find((l) => l.id === session.lessonId) ?? null);
      setReady(true);
      // 단계 알약으로 돌아온 경우(?back=1)에는 진행 중인 화면으로 다시 보내지 않는다.
      const cameBack = new URLSearchParams(window.location.search).get("back") === "1";
      if (session.step !== "keywords" && !cameBack) {
        router.replace(routeForStep(session.step, sessionId));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, hydrate, router]);

  if (!ready) {
    return (
      <div className="flex h-dvh items-center justify-center text-ink-soft">
        <p>불러오는 중</p>
      </div>
    );
  }

  // 노트에서 쓴 카드는 아직 판서에 놓기 전이라 unplacedCards에 있다. 판서에 놓은 카드와 합쳐서 센다.
  const allCards = [...board.cards, ...unplacedCards];
  const cardCount = allCards.length;
  // 수업 준비 바가 등불 선(80%)을 넘어야 판서하러 갈 수 있다. 몇 개 모자란지는 알리지 않는다.
  const ratio = readyRatio(coverage);
  const canProceed = coverage?.passed ?? false;

  function handleAddCard(text: string) {
    const duplicate = findSpacingDuplicate(allCards, text);
    if (duplicate) {
      setPendingDuplicate({ text, existing: duplicate });
      return;
    }
    addCard(text);
  }

  async function proceedToBoard() {
    await goToStep("board");
    router.push(routeForStep("board", sessionId));
  }

  return (
    <SessionShell
      layout="stage"
      guideClassName="bottom-4 left-4"
      currentStep="keywords"
      sessionId={sessionId}
      saveStatus={saveStatus}
      onExit={() => router.push("/home")}
      guideSlot={
        <Guide
          getLine={() => {
            const questions = lesson?.recallQuestions ?? [];
            if (questions.length === 0) return copy.keywords.bookHint;
            const line = questions[recallIndexRef.current % questions.length];
            recallIndexRef.current += 1;
            return line;
          }}
          activitySignal={cardCount}
        />
      }
    >
      <NoteBook
        todayQuestion={lesson?.todayQuestion ?? ""}
        pageRange={lesson?.pageRange}
        leftExtra={
          <div>
            <p className="font-display text-[18px] text-ink">{copy.keywords.ready}</p>
            <div className="mt-1">
              <ReadyBar ratio={ratio} sparkle={ratio >= 1} />
            </div>
            {canProceed ? (
              <span role="status" className="mt-1 inline-block rounded-full bg-meadow px-3 py-1 text-[14px] text-ink">
                {ratio >= 1 ? copy.keywords.readyDone : copy.keywords.lanternPassed}
              </span>
            ) : null}
          </div>
        }
        rightPage={
          <>
            <CardInput
              label={copy.keywords.inputLabel}
              placeholder={copy.keywords.inputPlaceholder}
              onAdd={handleAddCard}
              variant="note"
            />
            <h2 className="font-display text-[18px] text-ink">{copy.keywords.cardCount(cardCount)}</h2>
            <ul className="flex max-h-[330px] flex-wrap gap-[10px] overflow-y-auto" aria-label="쓴 카드 목록">
              {allCards.map((card) => (
                <li key={card.id}>
                  <button
                    type="button"
                    onClick={() => setEditingCard(card)}
                    className={`${NOTE_CARD_CLASS} transition hover:brightness-95`}
                  >
                    {card.text}
                  </button>
                </li>
              ))}
            </ul>
          </>
        }
        footer={
          <>
            {saveStatus === "error" ? (
              <Button variant="secondary" onClick={retrySave} className="h-[55px] shrink-0">
                {copy.keywords.saveRetry}
              </Button>
            ) : null}
            {!canProceed && saveStatus !== "error" ? (
              <span role="status" className="text-[14px] text-ink-soft">
                {copy.keywords.needMoreWords}
              </span>
            ) : null}
            <Button onClick={proceedToBoard} disabled={!canProceed} className="h-[55px] shrink-0">
              {copy.keywords.next}
            </Button>
          </>
        }
      />

      <CardEditSheet
        key={editingCard?.id ?? "closed"}
        card={editingCard}
        onClose={() => setEditingCard(null)}
        onSaveText={(text) => editingCard && updateCardText(editingCard.id, text)}
        onDelete={() => editingCard && deleteCard(editingCard.id)}
      />

      <Sheet
        title={copy.keywords.duplicate.question}
        open={pendingDuplicate !== null}
        onClose={() => setPendingDuplicate(null)}
      >
        {pendingDuplicate ? (
          <div className="flex flex-col gap-3">
            <p className="text-lg text-ink">
              {pendingDuplicate.existing.text} / {pendingDuplicate.text}
            </p>
            <Button onClick={() => setPendingDuplicate(null)}>
              {copy.keywords.duplicate.merge}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                addCard(pendingDuplicate.text);
                setPendingDuplicate(null);
              }}
            >
              {copy.keywords.duplicate.keepBoth}
            </Button>
          </div>
        ) : null}
      </Sheet>
    </SessionShell>
  );
}
