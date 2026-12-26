"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import type { LessonStep, Line as BoardLine, Session, Utterance } from "@/lib/types";
import { boardWords } from "@/lib/rules/boardWords";
import { routeForStep } from "@/lib/rules/sessionRoutes";
import { withEun, withGwa } from "@/lib/rules/korean";
import { SessionShell } from "@/components/session/SessionShell";
import type { ConfirmedUtterance } from "@/components/session/MicInput";
import { DialogueBubble, type DialogueMessage } from "@/components/session/DialogueBubble";
import { ReadOnlyBoardFrame } from "@/components/board/ReadOnlyBoardFrame";
import { STUDENT_SEAT, StudentWorld } from "@/components/world/StudentWorld";
import { Button } from "@/components/ui/Button";

const MAX_QUESTIONS = 3;

export default function QuestionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: sessionId } = use(params);
  const router = useRouter();

  const [session, setSession] = useState<Session | null>(null);
  const [voiceAllowed, setVoiceAllowed] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [typing, setTyping] = useState(false);
  const [nickname, setNickname] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [loaded, children] = await Promise.all([api.getSession(sessionId), api.getChildren()]);
      if (cancelled) return;
      if (loaded.step === "keywords" || loaded.step === "board" || loaded.step === "explain") {
        router.replace(routeForStep(loaded.step, sessionId));
        return;
      }
      setSession(loaded);
      const child = children.find((c) => c.id === loaded.childId);
      setVoiceAllowed(child?.voiceAllowed ?? false);
      setNickname(child?.nickname ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, router]);

  if (!session) {
    return (
      <div className="flex h-dvh items-center justify-center text-ink-soft">
        <p>불러오는 중</p>
      </div>
    );
  }

  const unlabeledLinks: BoardLine[] = session.board.lines
    .filter((line) => !line.label || line.label.trim() === "")
    .slice(0, MAX_QUESTIONS);
  const link = unlabeledLinks[currentIndex] ?? null;
  const isLast = currentIndex >= unlabeledLinks.length - 1;

  function cardText(cardId: string): string {
    return session?.board.cards.find((c) => c.id === cardId)?.text ?? "";
  }

  // 이 화면에서는 판서를 고치지 않으므로 단계만 바꾼다
  async function moveToStep(step: LessonStep) {
    await api.setSessionStep(sessionId, step);
    router.push(routeForStep(step, sessionId));
  }

  async function advance() {
    if (isLast) {
      await moveToStep("check");
    } else {
      setCurrentIndex((i) => i + 1);
    }
  }

  async function handleConfirmed(confirmed: ConfirmedUtterance) {
    if (!link) return;
    const utterance: Utterance = {
      id: crypto.randomUUID(),
      kind: "answer",
      input: confirmed.input,
      rawText: confirmed.rawText,
      correctedText: confirmed.correctedText,
      confirmedText: confirmed.confirmedText,
      lineId: link.id,
      createdAt: new Date().toISOString(),
    };
    setSession(await api.saveUtterance(sessionId, utterance));
  }

  if (unlabeledLinks.length === 0 || !link) {
    void moveToStep("check");
    return null;
  }

  const questionText = copy.question.askWhyLinked(withGwa(cardText(link.from)), withEun(cardText(link.to)));

  // 대화창에는 가장 최근 말을 보여준다: 학생의 질문, 아이가 답하면 아이의 답.
  // 답은 저장된 수업에서 찾으므로 이전 질문으로 돌아가거나 다시 들어와도 보인다
  const answer = session.utterances.findLast((utterance) => utterance.lineId === link.id);
  const latest: DialogueMessage = answer
    ? { id: answer.id, speaker: "teacher", text: answer.confirmedText }
    : { id: `q-${link.id}`, speaker: "student", text: questionText };

  return (
    <SessionShell
      layout="stage"
      currentStep="question"
      saveStatus="saved"
      onExit={() => router.push("/home")}
      onStepBack={moveToStep}
    >
      {/* 왼쪽: 칠판. 질문한 선을 노란 점선으로 강조하고, 보기만 한다 */}
      <ReadOnlyBoardFrame board={session.board} highlightLineId={link.id}>
        <span className="absolute top-[96px] right-[412px] rounded-full bg-sun px-3 py-1 text-sm whitespace-nowrap text-ink">
          {copy.question.counter(currentIndex + 1, unlabeledLinks.length)}
        </span>
      </ReadOnlyBoardFrame>

      {/* 오른쪽: 3D 학생. 질문하는 글자가 나오는 동안만 손을 든다 */}
      <StudentWorld feet={STUDENT_SEAT} action="sit-idle" raiseHand={typing && latest.speaker === "student"} />

      {/* 아래: 대화창. 칠판과 같은 너비와 시작점. 말하기(마이크)와 글쓰기는 이 안에서 한다. 답한 뒤에도 더 말할 수 있다 */}
      <div className="absolute bottom-8 left-[14px]">
        {/* 답한 뒤에도 무엇을 물었는지 보이게 질문을 작게 남긴다 */}
        {answer ? (
          <p className="absolute top-[-14px] right-6 z-10 max-w-[400px] truncate rounded-full bg-sky px-4 py-1.5 text-[15px] text-ink">
            {questionText}
          </p>
        ) : null}
        {/* 질문이 바뀌면 새로 연다. 쓰거나 말하던 것이 다른 질문의 답으로 들어가지 않는다 */}
        <DialogueBubble
          key={link.id}
          message={latest}
          teacherTag={nickname ?? copy.explain.teacherTag}
          studentTag={copy.explain.studentTag}
          onTypingChange={setTyping}
          input={{ sessionId, wordHints: boardWords(session.board), voiceAllowed, onConfirmed: handleConfirmed }}
        />
      </div>

      {/* 버튼이 셋이어도 대화창을 덮지 않게 안쪽 여백을 줄인다 */}
      <div className="absolute right-8 bottom-8 flex items-center gap-2 whitespace-nowrap">
        {currentIndex > 0 ? (
          <Button variant="soft" className="h-[55px] px-4!" onClick={() => setCurrentIndex((i) => i - 1)}>
            {copy.question.previous}
          </Button>
        ) : null}
        <Button variant="soft" className="h-[55px] px-4!" onClick={advance}>
          {copy.question.skip}
        </Button>
        <Button className="h-14 px-4!" disabled={!answer} onClick={advance}>
          {isLast ? copy.question.doneToCheck : copy.question.next}
        </Button>
      </div>
    </SessionShell>
  );
}
