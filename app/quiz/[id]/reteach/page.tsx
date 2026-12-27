"use client";

import { use, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { choiceNumber, copy } from "@/content/copy";
import type { Board, Child, QuizItem, Utterance } from "@/lib/types";
import { useQuizStore } from "@/stores/quizStore";
import { boardWords } from "@/lib/rules/boardWords";
import { nextReteachItem, routeForQuiz } from "@/lib/rules/quizRoutes";
import { MicInput, type ConfirmedUtterance } from "@/components/session/MicInput";
import type { ChatMessage } from "@/components/session/ChatLog";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { QuizShell } from "@/components/quiz/QuizShell";
import { ReviewPanel } from "@/components/quiz/ReviewPanel";
import { StudentWave } from "@/components/world/StudentWave";

const MAX_RE_EXPLAINS = 2;
// 왼쪽 카드의 버튼 줄(힌트, 판서 고치기, 판서 보기)이 한 줄에 들어가도록 조금 줄인 버튼
const ROW_BUTTON = "h-[52px] px-3! text-base!";

// 객관식은 고른 번호와 보기 글을 함께 보여준다. 모르겠다는 답은 그대로 둔다.
function answerText(item: QuizItem): string {
  if (item.qtype === "multiple_choice" && item.choices && item.choices[item.aiAnswer]) {
    return copy.quiz.reteach.choiceAnswer(item.aiAnswer, item.choices[item.aiAnswer]);
  }
  return item.aiAnswer === "모르겠어요" ? copy.quiz.notLearned : item.aiAnswer;
}

// 객관식 문제의 보기. 시험지와 같은 동그라미 번호를 쓴다.
function Choices({ item }: { item: QuizItem }) {
  if (item.qtype !== "multiple_choice" || !item.choices) return null;
  return (
    <ul aria-label={copy.quiz.reteach.choicesLabel} className="flex w-full flex-col gap-0.5 text-[16px] leading-tight text-ink">
      {Object.entries(item.choices).map(([key, text]) => (
        <li key={key} className="flex gap-2">
          <span className="shrink-0">{choiceNumber(key)}</span>
          {text}
        </li>
      ))}
    </ul>
  );
}

// D4. 다시 설명하기 (docs/screens.md D4, Figma 8:195)
export default function QuizReteachPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: quizId } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const itemIdParam = searchParams.get("item");
  const isAskBack = searchParams.get("mode") === "askback";

  const [ready, setReady] = useState(false);
  const [child, setChild] = useState<Child | null>(null);
  const [board, setBoard] = useState<Board | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [explained, setExplained] = useState(false);
  const [showBoard, setShowBoard] = useState(false);
  const [composing, setComposing] = useState(false);
  const [sending, setSending] = useState(false);

  const quiz = useQuizStore((state) => state.quiz);
  const hydrate = useQuizStore((state) => state.hydrate);
  const requestHint = useQuizStore((state) => state.requestHint);
  const reExplainItem = useQuizStore((state) => state.reExplainItem);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await api.getQuiz(quizId);
      if (cancelled) return;
      hydrate(loaded);
      const [session, children] = await Promise.all([api.getSession(loaded.sessionId), api.getChildren()]);
      if (cancelled) return;
      setChild(children.find((c) => c.id === session.childId) ?? null);
      setBoard(session.board);
      if (loaded.status !== "in_progress") {
        router.replace(routeForQuiz(loaded));
        return;
      }
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizId]);

  if (!ready || !quiz || !board) return null;

  const voiceAllowed = child?.voiceAllowed ?? false;
  const wordHints = boardWords(board);

  // 되묻기 모드: 다 맞은 날, 학생이 한 문제를 왜 그런지 묻는다
  if (isAskBack) {
    const followupItem = quiz.followup ? quiz.items.find((i) => i.itemId === quiz.followup) : quiz.items[0];
    const itemNumber = followupItem ? quiz.items.indexOf(followupItem) + 1 : 1;
    const askBackMessages: ChatMessage[] = [
      { id: "askback-line", speaker: "student", text: copy.quiz.reteach.askBackLine(itemNumber) },
      ...chatMessages,
      ...(explained ? [{ id: "askback-ack", speaker: "student" as const, text: copy.quiz.reteach.askBackAck }] : []),
    ];

    return (
      <QuizShell currentStep={3} onExit={() => router.push("/home")}>
        <div className="absolute top-[77px] left-[25px] flex h-[598px] w-[598px] flex-col items-center gap-4 rounded-[28px] border-2 border-wood-light bg-paper p-[26px] shadow-[0px_12px_24px_0px_#4a33263d]">
          <div className="relative h-[170px] w-[170px] shrink-0">
            <StudentWave size={{ width: 170, height: 170 }} fallback={null} />
          </div>
          <p className="font-display text-2xl text-ink">{copy.quiz.reteach.askBackLine(itemNumber)}</p>
          {followupItem ? (
            <div className="flex w-full flex-col gap-1.5 rounded-[14px] bg-sky p-4">
              <p className="text-[13px] text-ink-soft">{copy.quiz.reteach.numberChip(itemNumber)}</p>
              <p className="font-display text-[22px] text-ink">{followupItem.prompt}</p>
              <Choices item={followupItem} />
              <p className="text-[15px] text-ink-soft">{answerText(followupItem)}</p>
            </div>
          ) : null}
        </div>

        <ReviewPanel messages={askBackMessages} showBoard={false} action={composing ? "sit-listen" : "sit-idle"}>
          {!explained ? (
            <MicInput
              sessionId={quiz.sessionId}
              wordHints={wordHints}
              voiceAllowed={voiceAllowed}
              onComposeChange={setComposing}
              onConfirmed={(confirmed) => {
                setChatMessages((prev) => [...prev, { id: crypto.randomUUID(), speaker: "teacher", text: confirmed.confirmedText }]);
                if (confirmed.confirmedText.length >= 5) setExplained(true);
              }}
            />
          ) : null}
        </ReviewPanel>

        {explained ? (
          <div className="absolute right-8 bottom-8">
            <Button onClick={() => router.push(`/quiz/${quizId}/done`)}>{copy.quiz.askBackDone}</Button>
          </div>
        ) : null}
      </QuizShell>
    );
  }

  // 일반 다시 설명 모드
  // 판서를 고치고 나면 이 문제의 다시 설명으로 돌아오도록 알려 준다.
  const boardEditHref = `/session/${quiz.sessionId}/board?quiz=${quizId}${itemIdParam ? `&item=${itemIdParam}` : ""}`;
  const item = quiz.items.find((i) => i.itemId === itemIdParam);
  const itemNumber = item ? quiz.items.indexOf(item) + 1 : 0;
  const isWrong = Boolean(item?.result && item.result.state !== "correct");
  const canReExplain = item?.result ? item.result.canReExplain && item.result.reExplainsLeft > 0 : false;
  const isRound1 = quiz.roundNo === 1;
  const isForgotten = !isRound1 && isWrong;
  const usedRetries = item?.result ? MAX_RE_EXPLAINS - item.result.reExplainsLeft : 0;
  const reExplainedCorrect = item?.result?.state === "correct" && chatMessages.length > 0;
  const hintsLeft = item ? Math.max(item.hintSteps - item.hints.length, 0) : 0;

  // 학생이 왜 그렇게 답했는지는 학생의 말로 먼저 하고, 이어서 왜 틀렸는지 묻는다
  const viewBoardButton = (
    <Button variant="secondary" className={ROW_BUTTON} onClick={() => setShowBoard((v) => !v)}>
      <Icon name="eye" className="mr-2" />
      {showBoard ? copy.quiz.reteach.closeBoard : copy.quiz.reteach.viewBoard}
    </Button>
  );

  const messages: ChatMessage[] = [
    ...(item?.aiReason ? [{ id: "ai-reason", speaker: "student" as const, text: item.aiReason }] : []),
    { id: "ask-why-wrong", speaker: "student", text: copy.quiz.reteach.askWhyWrong },
    ...chatMessages,
  ];

  async function handleConfirmed(confirmed: ConfirmedUtterance) {
    if (!itemIdParam) return;
    const utterance: Utterance = {
      id: crypto.randomUUID(),
      kind: "reteach",
      input: confirmed.input,
      rawText: confirmed.rawText,
      correctedText: confirmed.correctedText,
      confirmedText: confirmed.confirmedText,
      itemId: itemIdParam,
      createdAt: new Date().toISOString(),
    };
    // 보낸 말을 바로 보여 주고, 학생의 답을 기다린다. 보내지 못했으면 지우고 입력칸에 되돌린다(MicInput)
    setChatMessages((prev) => [...prev, { id: utterance.id, speaker: "teacher", text: confirmed.confirmedText }]);
    setSending(true);
    try {
      await reExplainItem(itemIdParam, utterance);
    } catch (error) {
      setChatMessages((prev) => prev.filter((message) => message.id !== utterance.id));
      throw error;
    } finally {
      setSending(false);
    }
  }

  async function handleHint() {
    if (!item || !itemIdParam) return;
    await requestHint(itemIdParam, (item.hints.length + 1) as 1 | 2);
  }

  function handleContinue() {
    const next = nextReteachItem(quiz!, itemIdParam);
    if (next) {
      setChatMessages([]); // 같은 화면에서 문제만 바뀌므로 앞 문제의 대화를 비운다
      router.push(`/quiz/${quizId}/reteach?item=${next.itemId}`);
    } else {
      router.push(`/quiz/${quizId}/grade`);
    }
  }

  return (
    <QuizShell currentStep={3} onExit={() => router.push("/home")}>
      {/* 왼쪽: 틀린 문제 카드 */}
      <div className="absolute top-[77px] left-[25px] flex h-[598px] w-[598px] flex-col items-start gap-4 overflow-y-auto rounded-[28px] border-2 border-wood-light bg-paper p-[26px] shadow-[0px_12px_24px_0px_#4a33263d]">
        {item ? (
          <>
            <div className="flex items-center gap-2 text-[13px] text-ink">
              <span className="rounded-full bg-cream px-3 py-1">{copy.quiz.reteach.numberChip(itemNumber)}</span>
              <span className="rounded-full bg-point px-3 py-1">{copy.quiz.roundLabel(quiz.roundNo)}</span>
              <span className="rounded-full bg-cream px-3 py-1">
                {copy.quiz.reteach.retriesChip(usedRetries, MAX_RE_EXPLAINS)}
              </span>
            </div>
            <h1 className="w-full font-display text-[28px] leading-tight text-ink">{item.prompt}</h1>
            <Choices item={item} />

            <div className="flex w-full flex-col gap-1.5 rounded-[14px] bg-sky p-4">
              <p className="text-[13px] text-ink-soft">{copy.quiz.reteach.studentAnswerLabel}</p>
              <p className="font-display text-[24px] text-ink">{answerText(item)}</p>
            </div>

            {/* 정답은 학생이 맞혔거나 다시 설명할 기회를 다 쓴 뒤에 열린다 (서버가 그때까지 null을 보낸다) */}
            {!canReExplain && item.result ? (
              <div className="w-full rounded-[14px] border-2 border-leaf bg-paper p-4">
                {item.result.correctAnswer ? (
                  <p className="font-display text-[20px] text-ink">
                    {copy.quiz.reteach.correctAnswer(item.result.correctAnswer, item.choices?.[item.result.correctAnswer])}
                  </p>
                ) : null}
                {item.result.answerReason ? <p className="mt-1 text-[15px] text-ink-soft">{item.result.answerReason}</p> : null}
              </div>
            ) : null}

            {/* 다시 설명할 기회를 다 쓴 뒤에도 판서는 다시 볼 수 있다 */}
            {!canReExplain && board ? viewBoardButton : null}

            {/* 1회차는 힌트와 판서 고치기, 2·3회차는 잊어버렸다는 알림만 */}
            {canReExplain ? (
              <div className="flex w-full flex-col items-start gap-2.5 rounded-[14px] bg-cream p-4">
                {isForgotten ? (
                  <>
                    <p className="text-base text-coral-dark">{copy.quiz.forgottenNotice}</p>
                    {/* 2, 3회차에도 판서는 고칠 수 있다. 힌트는 1회차에서만 준다 */}
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        className={ROW_BUTTON}
                        onClick={() => router.push(boardEditHref)}
                      >
                        <Icon name="crayon" className="mr-2" />
                        {copy.quiz.editBoard}
                      </Button>
                      {viewBoardButton}
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-base text-ink">
                      {copy.quiz.reteach.guide.split(/(?<=[.!?])\s+/).map((sentence) => (
                        <span key={sentence} className="block">
                          {sentence}
                        </span>
                      ))}
                      <span className="mt-1 block text-sm text-ink-soft">{copy.quiz.reteach.guideSub}</span>
                    </p>
                    {item.hints.map((hint) => (
                      <p key={hint.step} className="w-full rounded-lg bg-paper px-3 py-2 text-[15px] text-ink">
                        {hint.text}
                      </p>
                    ))}
                    <div className="flex flex-wrap items-center gap-2">
                      {item.canHint ? (
                        <Button variant="secondary" className={ROW_BUTTON} onClick={handleHint}>
                          <Icon name="bulb" className="mr-2" />
                          {copy.quiz.reteach.hintButton(hintsLeft)}
                        </Button>
                      ) : null}
                      <Button
                        variant="secondary"
                        className={ROW_BUTTON}
                        onClick={() => router.push(boardEditHref)}
                      >
                        <Icon name="crayon" className="mr-2" />
                        {copy.quiz.editBoard}
                      </Button>
                      {viewBoardButton}
                    </div>
                  </>
                )}
              </div>
            ) : null}
          </>
        ) : null}
      </div>

      <ReviewPanel
        messages={messages}
        board={board}
        showBoard={showBoard}
        action={composing ? "sit-listen" : "sit-idle"}
      >
        {canReExplain ? (
          <MicInput
            sessionId={quiz.sessionId}
            wordHints={wordHints}
            voiceAllowed={voiceAllowed}
            onConfirmed={handleConfirmed}
            onComposeChange={setComposing}
          />
        ) : null}
      </ReviewPanel>

      <div className="absolute right-8 bottom-8 flex items-center gap-3">
        {canReExplain ? (
          <Button disabled={sending} onClick={() => router.push(`/quiz/${quizId}/solve?item=${itemIdParam}`)}>
            {copy.quiz.retrySolve}
          </Button>
        ) : (
          <>
            {/* 다시 설명해서 맞았다면, 가르친 판서도 고칠 수 있게 판서로 돌아가는 길을 연다 */}
            {reExplainedCorrect ? (
              <Button variant="secondary" onClick={() => router.push(boardEditHref)}>
                <Icon name="crayon" className="mr-2" />
                {copy.quiz.editBoard}
              </Button>
            ) : null}
            <Button onClick={handleContinue}>{copy.quiz.next}</Button>
          </>
        )}
      </div>
    </QuizShell>
  );
}
