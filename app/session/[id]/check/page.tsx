"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import type { Board, QuizItem, Utterance } from "@/lib/types";
import { useQuizStore } from "@/stores/quizStore";
import { SessionShell } from "@/components/session/SessionShell";
import { MicInput, type ConfirmedUtterance } from "@/components/session/MicInput";
import { ChatLog, type ChatMessage } from "@/components/session/ChatLog";
import { BoardCanvas } from "@/components/board/BoardCanvas";
import { StudentWorld } from "@/components/world/StudentWorld";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

export default function CheckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: sessionId } = use(params);
  const router = useRouter();

  const [ready, setReady] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [voiceAllowed, setVoiceAllowed] = useState(false);
  const [board, setBoard] = useState<Board | null>(null);
  const [showBoard, setShowBoard] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const quiz = useQuizStore((state) => state.quiz);
  const hydrate = useQuizStore((state) => state.hydrate);
  const start = useQuizStore((state) => state.start);
  const markItem = useQuizStore((state) => state.markItem);
  const reExplainItem = useQuizStore((state) => state.reExplainItem);
  const requestHint = useQuizStore((state) => state.requestHint);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await api.getSession(sessionId);
      if (cancelled) return;
      setBoard(loaded.board);

      const result = await api.finishSession(sessionId);
      if (cancelled) return;
      if (!result.basicQuiz) {
        router.replace(`/session/${sessionId}/done`);
        return;
      }
      hydrate(result.basicQuiz);
      if (result.basicQuiz.status === "scheduled") {
        await start();
      }

      const children = await api.getChildren();
      if (cancelled) return;
      const child = children.find((c) => c.id === loaded.childId);
      setVoiceAllowed(child?.voiceAllowed ?? false);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, hydrate, start, router]);

  async function handleMark(itemId: string, mark: "O" | "X") {
    const result = await markItem(itemId, mark);
    if (result) {
      // 학생의 반응. 아이의 채점이 시스템 채점과 달라도 알리지 않는다
      const line = result.aiLine ?? (result.state === "correct" ? copy.check.studentAckLine : copy.check.studentWrongLine);
      setChatMessages((prev) => [...prev, { id: `mark-${itemId}`, speaker: "student", text: line }]);
    }
  }

  async function handleConfirmed(itemId: string, confirmed: ConfirmedUtterance) {
    const utterance: Utterance = {
      id: crypto.randomUUID(),
      kind: "explain",
      input: confirmed.input,
      rawText: confirmed.rawText,
      correctedText: confirmed.correctedText,
      confirmedText: confirmed.confirmedText,
      itemId,
      createdAt: new Date().toISOString(),
    };
    await reExplainItem(itemId, utterance);
    setChatMessages((prev) => [...prev, { id: utterance.id, speaker: "teacher", text: confirmed.confirmedText }]);
  }

  async function handleHint(itemId: string) {
    const item = quiz?.items.find((i) => i.itemId === itemId);
    if (!item) return;
    await requestHint(itemId, (item.hints.length + 1) as 1 | 2);
  }

  function goNext() {
    if (currentIndex >= (quiz?.items.length ?? 0) - 1) {
      router.push(`/session/${sessionId}/done`);
    } else {
      setCurrentIndex((i) => i + 1);
      setChatMessages([]);
    }
  }

  if (!ready || !quiz) {
    return (
      <div className="flex h-dvh items-center justify-center text-ink-soft">
        <p>불러오는 중</p>
      </div>
    );
  }

  const item: QuizItem | null = quiz.items[currentIndex] ?? null;
  const hasResult = item?.result !== null;
  const isCorrectState = item?.result?.state === "correct";
  const isLast = currentIndex >= quiz.items.length - 1;
  const needsReExplain = hasResult && !isCorrectState;
  const reExplainDone = needsReExplain && item && item.result && item.result.reExplainsLeft <= 0;
  const resolved = isCorrectState || reExplainDone;
  const marked = item?.result?.mark ?? null;
  const canAskReExplain = needsReExplain && !reExplainDone && item;

  const oxBase = "flex h-[88px] w-[140px] items-center justify-center rounded-2xl font-display text-5xl transition";

  return (
    <SessionShell
      layout="stage"
      currentStep="check"
      saveStatus="saved"
      onExit={() => router.push("/home")}
    >
      {/* 왼쪽: 확인 문제 카드 */}
      <div className="absolute top-[88px] left-6 flex h-[592px] w-[600px] flex-col items-start gap-4 overflow-y-auto rounded-3xl border-2 border-wood-light bg-paper p-6 shadow-[0px_12px_24px_0px_#4a33263d]">
        {item ? (
          <>
            <span className="rounded-full bg-cream px-3 py-1 text-sm whitespace-nowrap text-ink">
              {copy.check.counter(currentIndex + 1, quiz.items.length)}
            </span>
            <p className="w-[552px] font-display text-2xl text-ink">{item.prompt}</p>

            {/* 학생의 답과 한마디 */}
            <div className="flex w-full flex-col items-start gap-1.5 rounded-[14px] bg-sky p-4">
              <p className="text-[13px] text-ink-soft">{copy.check.studentAnswerLabel}</p>
              {item.qtype === "multiple_choice" && item.choices ? (
                <ul className="flex w-full flex-col">
                  {Object.entries(item.choices).map(([key, text]) => (
                    <li
                      key={key}
                      className={`flex items-center gap-2 rounded-lg px-2 py-0.5 text-[15px] ${
                        item.aiAnswer === key ? "bg-paper/70 font-display text-ink" : "text-ink-soft"
                      }`}
                    >
                      <span className="w-5 text-center">{key}</span>
                      {text}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="font-display text-[22px] text-ink">{item.aiAnswer}</p>
              )}
              {item.aiReason ? <p className="text-[15px] text-ink-soft">&ldquo;{item.aiReason}&rdquo;</p> : null}
            </div>

            {/* O, X: 아이가 직접 채점한다 */}
            <div className="flex gap-4">
              <button
                type="button"
                disabled={hasResult}
                onClick={() => handleMark(item.itemId, "O")}
                className={`${oxBase} border-2 ${
                  marked === "O" ? "border-leaf-dark bg-leaf-dark text-paper" : "border-wood-dark bg-paper text-ink"
                } ${hasResult ? "cursor-default" : "hover:brightness-95"}`}
              >
                O
              </button>
              <button
                type="button"
                disabled={hasResult}
                onClick={() => handleMark(item.itemId, "X")}
                className={`${oxBase} border-2 ${
                  marked === "X" ? "border-coral-dark bg-coral-dark text-paper" : "border-wood-dark bg-paper text-ink"
                } ${hasResult ? "cursor-default" : "hover:brightness-95"}`}
              >
                X
              </button>
            </div>

            {/* 다시 설명: 힌트 보기와 판서 고치기 */}
            {needsReExplain ? (
              <div className="flex w-full flex-col items-start gap-2.5 rounded-[14px] bg-cream p-4">
                <p className="w-[520px] text-base text-ink">{copy.check.reExplainGuide}</p>
                {item.hints.map((hint) => (
                  <p key={hint.step} className="w-full rounded-lg bg-paper px-3 py-2 text-[15px] text-ink">
                    {hint.text}
                  </p>
                ))}
                {!reExplainDone ? (
                  <div className="flex items-center gap-2">
                    {item.canHint ? (
                      <Button variant="secondary" className="h-[59px]" onClick={() => handleHint(item.itemId)}>
                        <Icon name="bulb" className="mr-2" />
                        {copy.check.hintButton(item.hints.length + 1)}
                      </Button>
                    ) : null}
                    <Button
                      variant="secondary"
                      className="h-[59px]"
                      onClick={() => router.push(`/session/${sessionId}/board`)}
                    >
                      <Icon name="crayon" className="mr-2" />
                      {copy.explain.editBoard}
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </>
        ) : null}
      </div>

      {/* 오른쪽: 학생 패널 */}
      <div className="absolute top-20 left-[648px] flex h-[600px] w-[360px] flex-col gap-3 rounded-3xl bg-cream p-4 shadow-[0px_12px_24px_0px_#4a33263d]">
        <div className="relative h-[246px] w-[328px] shrink-0 rounded-2xl">
          {showBoard && board ? (
            <div className="absolute top-0 left-1 h-[240px] w-[320px] overflow-hidden rounded-lg bg-board">
              <BoardCanvas
                board={board}
                mode="move"
                groupSelection={[]}
                linkFrom={null}
                onCardTap={() => {}}
                onCardMove={() => {}}
                onGroupSelectionChange={() => {}}
                onLinkCardTap={() => {}}
                onLinkTap={() => {}}
                readOnly
              />
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => setShowBoard((v) => !v)}
            className="absolute top-2 right-[6px] z-10 rounded-full bg-paper px-3 py-1 text-sm whitespace-nowrap text-ink"
          >
            {showBoard ? copy.check.closeBoard : copy.check.viewBoard}
          </button>
        </div>

        <ChatLog messages={chatMessages} fill />

        {canAskReExplain ? (
          <div className="shrink-0">
            <MicInput
              wordHints={[]}
              voiceAllowed={voiceAllowed}
              onConfirmed={(confirmed) => handleConfirmed(item.itemId, confirmed)}
            />
          </div>
        ) : null}
      </div>

      {/* 판서를 닫아 둔 동안에만 3D 학생이 패널 위쪽에 앉아 있다 */}
      {!showBoard ? (
        <StudentWorld feet={{ x: 828, y: 306 }} scale={0.5} action={hasResult ? "sit-idle" : "sit-write"} />
      ) : null}

      {/* 다음 문제 */}
      {needsReExplain && !resolved ? (
        <p className="absolute right-[200px] bottom-[42px] text-sm whitespace-nowrap text-ink-soft">
          {copy.check.explainDisabledReason}
        </p>
      ) : null}
      <div className="absolute right-8 bottom-8">
        <Button className="h-[55px] whitespace-nowrap" disabled={!resolved} onClick={goNext}>
          {isLast ? copy.check.finishCheck : copy.check.next}
        </Button>
      </div>
    </SessionShell>
  );
}
