"use client";

import { use, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import type { Board, QuizItem, Utterance } from "@/lib/types";
import { boardWords } from "@/lib/rules/boardWords";
import { useQuizStore } from "@/stores/quizStore";
import { nextReteachItem } from "@/lib/rules/quizRoutes";
import { GradeScene } from "@/components/quiz/GradeScene";
import { SolveScene } from "@/components/quiz/SolveScene";
import { useQuizHeader } from "@/components/quiz/useQuizHeader";
import { SessionShell } from "@/components/session/SessionShell";
import { MicInput, type ConfirmedUtterance } from "@/components/session/MicInput";
import { ChatLog, type ChatMessage } from "@/components/session/ChatLog";
import { BoardCanvas } from "@/components/board/BoardCanvas";
import { StudentWorld } from "@/components/world/StudentWorld";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { playSfx } from "@/lib/sound/sfx";
import { isCorrectButConfused, isMarkedCorrect } from "@/lib/rules/quizMarks";

const SOLVE_MS = 6_000; // 3문항이라 쪽지시험(10초)보다 짧게 푼다

// 학생이 시험지를 풀고(solving), 채점 결과를 공개한 뒤(grading), 틀린 문제만 다시 설명한다(reteach)
type Phase = "loading" | "solving" | "grading" | "reteach";

// 학생의 말. 다시 설명할 문제를 열거나 학생이 다시 풀면 이 말을 한다.
// 아이는 채점하지 않는다. 맞았는지 틀렸는지에 따라 학생이 한마디 한다.
function reactionMessages(item: QuizItem): ChatMessage[] {
  const result = item.result;
  if (!result) return [];
  const text =
    result.aiLine ??
    (result.state === "correct"
      ? copy.check.studentAckLine
      : isCorrectButConfused(result)
        ? copy.check.studentConfusedLine
        : copy.check.studentWrongLine);
  return [{ id: `result-${item.itemId}-${result.attemptNo}`, speaker: "student", text }];
}

export default function CheckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: sessionId } = use(params);
  const router = useRouter();
  // 판서를 고치고 돌아온 경우: 풀던 문제부터 다시 연다.
  const returnItemId = useSearchParams().get("item");

  const [phase, setPhase] = useState<Phase>("loading");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [startFailed, setStartFailed] = useState(false);
  const [currentItemId, setCurrentItemId] = useState<string | null>(null);
  const [voiceAllowed, setVoiceAllowed] = useState(false);
  const [board, setBoard] = useState<Board | null>(null);
  const [showBoard, setShowBoard] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [finishState, setFinishState] = useState<"idle" | "saving" | "error">("idle");

  const quiz = useQuizStore((state) => state.quiz);
  const hydrate = useQuizStore((state) => state.hydrate);
  const start = useQuizStore((state) => state.start);
  const reExplainItem = useQuizStore((state) => state.reExplainItem);
  const requestHint = useQuizStore((state) => state.requestHint);
  const finish = useQuizStore((state) => state.finish);
  const header = useQuizHeader(quiz);

  // 학생이 문제를 푼다. 답과 채점 결과가 함께 오지만, 결과는 "채점하러 가기"를 누른 뒤에 보여 준다.
  const solve = useCallback(async () => {
    setStartFailed(false);
    try {
      await start();
      setStartedAt(Date.now());
    } catch {
      setStartFailed(true); // 이 화면에 남아 다시 누를 수 있다
    }
  }, [start]);

  function openReteach(item: QuizItem) {
    setCurrentItemId(item.itemId);
    setChatMessages(reactionMessages(item));
    setPhase("reteach");
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [loaded, children] = await Promise.all([api.getSession(sessionId), api.getChildren()]);
      if (cancelled) return;
      setBoard(loaded.board);
      setVoiceAllowed(children.find((c) => c.id === loaded.childId)?.voiceAllowed ?? false);

      const { basicQuiz } = await api.finishSession(sessionId);
      if (cancelled) return;
      if (!basicQuiz || basicQuiz.status === "done") {
        router.replace(`/session/${sessionId}/done`);
        return;
      }
      hydrate(basicQuiz);
      if (basicQuiz.status === "scheduled") {
        setPhase("solving");
        await solve();
        return;
      }
      // 이미 푼 문제다. 판서를 고치고 돌아왔으면 그 문제로, 나갔다가 다시 왔으면 채점 결과부터 보여 준다.
      const returnItem = basicQuiz.items.find((i) => i.itemId === returnItemId);
      if (returnItem) {
        setCurrentItemId(returnItem.itemId);
        setChatMessages(reactionMessages(returnItem));
      }
      setPhase(returnItem ? "reteach" : "grading");
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, returnItemId, hydrate, solve, router]);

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
    // 보낸 말을 바로 보여 주고, 학생의 답을 기다린다. 보내지 못했으면 지우고 입력칸에 되돌린다(MicInput)
    setChatMessages((prev) => [...prev, { id: utterance.id, speaker: "teacher", text: confirmed.confirmedText }]);
    try {
      const updated = await reExplainItem(itemId, utterance);
      if (updated) {
        setChatMessages((prev) => [...prev, ...reactionMessages(updated)]);
        playSfx(isMarkedCorrect(updated.result) ? "correct" : "wrong");
      }
    } catch (error) {
      setChatMessages((prev) => prev.filter((message) => message.id !== utterance.id));
      throw error;
    }
  }

  async function handleHint(itemId: string) {
    const item = quiz?.items.find((i) => i.itemId === itemId);
    if (!item) return;
    await requestHint(itemId, (item.hints.length + 1) as 1 | 2);
  }

  async function finishCheck() {
    // 기본 문제를 끝낸 것으로 저장한다. 저장하지 않으면 홈의 오늘 할 일에 "이어서"로 계속 남는다.
    setFinishState("saving");
    try {
      await finish();
    } catch {
      setFinishState("error"); // 이 화면에 남아 다시 누를 수 있다
      return;
    }
    router.push(`/session/${sessionId}/done`);
  }

  if (phase === "loading" || !quiz) {
    return (
      <div className="flex h-dvh items-center justify-center text-ink-soft">
        <p>불러오는 중</p>
      </div>
    );
  }

  const shell = {
    layout: "stage" as const,
    currentStep: "check" as const,
    saveStatus: finishState === "idle" ? ("saved" as const) : finishState,
    onExit: () => router.push("/home"),
  };

  if (phase === "solving") {
    return (
      <SessionShell {...shell}>
        <SolveScene
          quiz={quiz}
          title={header.title}
          name={header.name}
          totalMs={SOLVE_MS}
          startedAt={startedAt}
          failed={startFailed}
          onRetry={solve}
          onGrade={() => setPhase("grading")}
        />
      </SessionShell>
    );
  }

  if (phase === "grading") {
    const wrongItem = nextReteachItem(quiz);
    return (
      <SessionShell {...shell}>
        <GradeScene
          quiz={quiz}
          title={header.title}
          name={header.name}
          action={
            wrongItem
              ? { label: copy.quiz.goReteach, onClick: () => openReteach(wrongItem) }
              : { label: copy.check.finishCheck, onClick: finishCheck, disabled: finishState === "saving" }
          }
        />
      </SessionShell>
    );
  }

  const currentIndex = quiz.items.findIndex((i) => i.itemId === currentItemId);
  const item: QuizItem | null = quiz.items[currentIndex] ?? null;
  const isCorrectState = item?.result?.state === "correct";
  // 다시 설명할 다른 문제. 없으면 이 문제를 마치고 수업을 끝낸다.
  const nextItem = nextReteachItem(quiz, currentItemId);
  const isLast = nextItem === null || nextItem.itemId === currentItemId;
  const needsReExplain = item?.result !== null && !isCorrectState;
  const reExplainDone = needsReExplain && item && item.result && item.result.reExplainsLeft <= 0;
  const resolved = isCorrectState || reExplainDone;
  const canAskReExplain = needsReExplain && !reExplainDone && item;

  return (
    <SessionShell {...shell}>
      {/* 왼쪽: 확인 문제 카드 */}
      <div className="absolute top-[88px] left-6 flex h-[592px] w-[600px] flex-col items-start gap-4 overflow-y-auto rounded-3xl border-2 border-wood-light bg-paper p-6 shadow-[0px_12px_24px_0px_#4a33263d]">
        {item ? (
          <>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-cream px-3 py-1 text-sm whitespace-nowrap text-ink">
                {copy.check.counter(currentIndex + 1, quiz.items.length)}
              </span>
              {/* 시스템이 채점한 결과. 맞았는지 틀렸는지만 알려 주고 점수나 개수는 보여 주지 않는다 */}
              {item.result ? (
                <span
                  role="status"
                  className={`rounded-full px-3 py-1 text-sm whitespace-nowrap text-paper ${isMarkedCorrect(item.result) ? "bg-leaf-dark" : "bg-coral-dark"}`}
                >
                  {isCorrectState
                    ? copy.check.verdictCorrect
                    : isCorrectButConfused(item.result)
                      ? copy.check.verdictConfusedRight
                      : copy.check.verdictWrong}
                </span>
              ) : null}
            </div>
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
                      onClick={() => router.push(`/session/${sessionId}/board?from=check&item=${item.itemId}`)}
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
              sessionId={sessionId}
              wordHints={boardWords(board)}
              voiceAllowed={voiceAllowed}
              onConfirmed={(confirmed) => handleConfirmed(item.itemId, confirmed)}
            />
          </div>
        ) : null}
      </div>

      {/* 판서를 닫아 둔 동안에만 3D 학생이 패널 위쪽에 앉아 있다 */}
      {!showBoard ? (
        <StudentWorld feet={{ x: 828, y: 306 }} scale={0.5} action="sit-idle" />
      ) : null}

      {/* 다음 문제 */}
      {needsReExplain && !resolved ? (
        <p className="absolute right-[200px] bottom-[42px] text-sm whitespace-nowrap text-ink-soft">
          {copy.check.explainDisabledReason}
        </p>
      ) : null}
      <div className="absolute right-8 bottom-8">
        <Button
          className="h-[55px] whitespace-nowrap"
          disabled={!resolved || finishState === "saving"}
          onClick={() => (isLast ? finishCheck() : openReteach(nextItem))}
        >
          {isLast ? copy.check.finishCheck : copy.check.next}
        </Button>
      </div>
    </SessionShell>
  );
}
