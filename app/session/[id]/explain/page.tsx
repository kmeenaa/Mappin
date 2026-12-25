"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import type { Utterance } from "@/lib/types";
import { useBoardStore } from "@/stores/boardStore";
import { routeForStep } from "@/lib/rules/sessionRoutes";
import { SessionShell } from "@/components/session/SessionShell";
import { ReadOnlyBoardFrame } from "@/components/board/ReadOnlyBoardFrame";
import type { ConfirmedUtterance } from "@/components/session/MicInput";
import { DialogueBubble, type DialogueMessage } from "@/components/session/DialogueBubble";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { STUDENT_SEAT, StudentWorld } from "@/components/world/StudentWorld";

export default function ExplainPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: sessionId } = use(params);
  const router = useRouter();

  const [ready, setReady] = useState(false);
  const [voiceAllowed, setVoiceAllowed] = useState(false);
  const [utterances, setUtterances] = useState<Utterance[]>([]);
  const [chatMessages, setChatMessages] = useState<DialogueMessage[]>([]);
  const [askSkip, setAskSkip] = useState(false);
  const [typing, setTyping] = useState(false);
  const [composing, setComposing] = useState(false);
  const [nodNonce, setNodNonce] = useState(0);
  const [nickname, setNickname] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; draft: string } | null>(null);

  const hydrate = useBoardStore((state) => state.hydrate);
  const board = useBoardStore((state) => state.board);
  const step = useBoardStore((state) => state.step);
  const saveStatus = useBoardStore((state) => state.saveStatus);
  const goToStep = useBoardStore((state) => state.goToStep);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [session, children] = await Promise.all([api.getSession(sessionId), api.getChildren()]);
      if (cancelled) return;
      hydrate(session);
      setUtterances(session.utterances);
      const child = children.find((c) => c.id === session.childId);
      setVoiceAllowed(child?.voiceAllowed ?? false);
      setNickname(child?.nickname ?? null);

      // 초기 채팅: 학생의 첫마디
      setChatMessages([{ id: "init", speaker: "student", text: copy.explain.studentLine }]);

      // 기존 utterances → 채팅 복원
      const restored: DialogueMessage[] = session.utterances
        .filter((u) => u.kind === "explain")
        .map((u) => ({ id: u.id, speaker: "teacher" as const, text: u.confirmedText }));
      if (restored.length > 0) {
        setChatMessages((prev) => [...prev, ...restored]);
      }

      setReady(true);
      if (session.step === "keywords" || session.step === "board") {
        router.replace(routeForStep(session.step, sessionId));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, hydrate, router]);

  const wordHints = [
    ...board.cards.map((card) => card.text),
    ...board.boxes.map((box) => box.name),
    ...board.lines.map((line) => line.label).filter((label): label is string => Boolean(label)),
  ];

  async function handleConfirmed(confirmed: ConfirmedUtterance) {
    const utterance: Utterance = {
      id: crypto.randomUUID(),
      kind: "explain",
      input: confirmed.input,
      rawText: confirmed.rawText,
      correctedText: confirmed.correctedText,
      confirmedText: confirmed.confirmedText,
      createdAt: new Date().toISOString(),
    };
    await api.saveUtterance(sessionId, utterance);
    setUtterances((prev) => [...prev, utterance]);
    setChatMessages((prev) => [...prev, { id: utterance.id, speaker: "teacher", text: confirmed.confirmedText }]);
    setNodNonce((n) => n + 1); // 설명을 다 들으면 고개를 끄덕인다(이해했다는 뜻은 아니다)
  }

  // 아이가 한 말을 고쳐 쓴다. 같은 id로 다시 저장해서 말이 늘어나지 않게 한다.
  async function handleSaveEdit() {
    if (!editing) return;
    const text = editing.draft.trim();
    const target = utterances.find((u) => u.id === editing.id);
    if (!text || !target) return;
    const fixed: Utterance = { ...target, confirmedText: text };
    await api.saveUtterance(sessionId, fixed);
    setUtterances((prev) => prev.map((u) => (u.id === fixed.id ? fixed : u)));
    setChatMessages((prev) => prev.map((m) => (m.id === fixed.id ? { ...m, text } : m)));
    setEditing(null);
  }

  async function goNext() {
    const hasUnlabeledLink = board.lines.some((line) => !line.label || line.label.trim() === "");
    const nextStep = hasUnlabeledLink ? "question" : "check";
    await goToStep(nextStep);
    router.push(routeForStep(nextStep, sessionId));
  }

  // 말하지 않고 넘어가려 하면 한 번 물어본다. 넘어가도 된다.
  async function handleDone() {
    if (utterances.length === 0) {
      setAskSkip(true);
      return;
    }
    await goNext();
  }

  if (!ready) {
    return (
      <div className="flex h-dvh items-center justify-center text-ink-soft">
        <p>불러오는 중</p>
      </div>
    );
  }

  const latest = chatMessages.length > 0 ? chatMessages[chatMessages.length - 1] : null;

  return (
    <SessionShell
      layout="stage"
      currentStep={step}
      saveStatus={saveStatus}
      onExit={() => router.push("/home")}
    >
      {/* 왼쪽: 고칠 수 없는 칠판 (시안 C3) */}
      <ReadOnlyBoardFrame board={board}>
        {/* 판서 고치기: 칠판 오른쪽 위 연필 */}
        <button
          type="button"
          aria-label={copy.explain.editBoard}
          title={copy.explain.editBoard}
          onClick={() => router.push(routeForStep("board", sessionId))}
          className="absolute top-[96px] right-[412px] flex h-11 w-11 items-center justify-center rounded-full border-2 border-wood-dark bg-paper text-wood-dark transition hover:brightness-95"
        >
          <Icon name="pencil" />
        </button>
      </ReadOnlyBoardFrame>

      {/* 오른쪽: 의자에 앉은 3D 학생. 못 불러오면 기본 도형이 선다 */}
      <StudentWorld
        feet={STUDENT_SEAT}
        action={composing ? "sit-listen" : "sit-idle"}
        fidget
        burst={{ animation: "sit-nod", nonce: nodNonce }}
        raiseHand={typing && latest?.speaker === "student"}
      />

      {/* 아래: 대화창. 칠판과 같은 너비와 시작점. 말하기(마이크)와 글쓰기는 이 안에서 한다 */}
      <div className="absolute bottom-8 left-[14px]">
        <DialogueBubble
          message={latest}
          teacherTag={nickname ?? copy.explain.teacherTag}
          studentTag={copy.explain.studentTag}
          onTypingChange={setTyping}
          onComposeChange={setComposing}
          onEdit={(message) => setEditing({ id: message.id, draft: message.text })}
          editLabel={copy.explain.editUtteranceLabel}
          input={{ wordHints, voiceAllowed, onConfirmed: handleConfirmed }}
        />
      </div>

      {/* 오른쪽 아래: 다 가르쳤어요 */}
      <div className="absolute right-8 bottom-8 flex items-center gap-3">
        <Button className="h-[55px]" onClick={handleDone}>
          {copy.explain.done}
        </Button>
      </div>

      {editing ? (
        <>
          <div className="absolute -inset-[200vmax] z-40 bg-ink/45" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={copy.explain.editUtterance}
            className="absolute top-[200px] left-[192px] z-50 flex w-[640px] flex-col gap-4 rounded-3xl bg-paper p-8"
          >
            <p className="font-display text-2xl text-ink">{copy.explain.editUtterance}</p>
            <textarea
              autoFocus
              value={editing.draft}
              onChange={(event) => setEditing({ ...editing, draft: event.target.value })}
              className="h-[220px] w-full resize-none rounded-2xl border-2 border-wood-light bg-cream p-4 text-[20px] leading-[1.5] text-ink outline-none focus:border-leaf-dark"
            />
            <div className="flex items-center justify-end gap-3">
              <Button variant="secondary" className="h-[59px]" onClick={() => setEditing(null)}>
                {copy.explain.editUtteranceCancel}
              </Button>
              <Button className="h-[55px]" disabled={editing.draft.trim().length === 0} onClick={handleSaveEdit}>
                {copy.explain.editUtteranceSave}
              </Button>
            </div>
          </div>
        </>
      ) : null}

      {askSkip ? (
        <>
          <div className="absolute -inset-[200vmax] z-40 bg-ink/45" />
          <div
            role="dialog"
            aria-label={copy.explain.skipConfirm}
            className="absolute top-[290px] left-[232px] z-50 flex w-[560px] flex-col items-center gap-5 rounded-3xl bg-paper p-8"
          >
            <p className="font-display text-2xl text-ink">{copy.explain.skipConfirm}</p>
            <div className="flex items-center gap-3">
              <Button variant="secondary" className="h-[59px]" onClick={() => setAskSkip(false)}>
                {copy.explain.skipConfirmNo}
              </Button>
              <Button className="h-[55px]" onClick={goNext}>
                {copy.explain.skipConfirmYes}
              </Button>
            </div>
          </div>
        </>
      ) : null}
    </SessionShell>
  );
}
