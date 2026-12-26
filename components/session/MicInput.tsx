"use client";

import { useEffect, useRef, useState } from "react";
import { copy } from "@/content/copy";
import { Icon } from "@/components/ui/Icon";
import { Button } from "@/components/ui/Button";
import { isVoiceAvailable, useVoiceInput, type ConfirmedUtterance } from "@/components/session/useVoiceInput";

export type { ConfirmedUtterance };

type MicInputProps = {
  /** 지금 수업. 서버가 이 수업의 차시에 맞춰 받아 적는다 */
  sessionId: string;
  /** 아이가 이미 쓴 카드/상자/선의 말. 비슷한 소리를 이 목록으로만 바꾼다 (3-6). */
  wordHints: string[];
  voiceAllowed: boolean;
  /** 확인한 말을 보낸다. Promise를 돌려주면 끝날 때까지 입력을 막고, 실패하면 쓴 글을 되돌려 준다 */
  onConfirmed: (utterance: ConfirmedUtterance) => void | Promise<void>;
  /** 아이가 말하거나 글을 쓰는 중이면 true (학생이 듣는 자세를 잡는 데 쓴다) */
  onComposeChange?: (composing: boolean) => void;
};

// 마이크로 말하거나 글로 쓴다. 마이크가 없거나 허락하지 않아도 끝까지 진행할 수 있다 (docs/screens.md C3 완료 기준).
export function MicInput({ sessionId, wordHints, voiceAllowed, onConfirmed, onComposeChange }: MicInputProps) {
  const [mode, setMode] = useState<"choice" | "text">(isVoiceAvailable(voiceAllowed) ? "choice" : "text");
  const [textValue, setTextValue] = useState("");
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false); // 화면이 바뀌기 전에 연달아 누른 것도 막는다
  const [sendFailed, setSendFailed] = useState(false);
  const voice = useVoiceInput({ sessionId, wordHints, voiceAllowed, onFallbackToText: () => setMode("text") });
  const { canUseVoice } = voice;
  const composing = voice.state === "listening" || textValue.length > 0;
  useEffect(() => {
    onComposeChange?.(composing);
  }, [composing, onComposeChange]);
  useEffect(() => () => onComposeChange?.(false), [onComposeChange]);

  // 답이 오는 데 몇 초 걸린다. 그동안 또 보내면 다시 설명할 기회가 한 번 더 줄어든다.
  async function send(utterance: ConfirmedUtterance) {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setSendFailed(false);
    try {
      await onConfirmed(utterance);
    } catch {
      setTextValue(utterance.confirmedText);
      setMode("text");
      setSendFailed(true);
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  function confirmVoice() {
    void send(voice.confirm());
    setMode(canUseVoice ? "choice" : "text");
  }

  function confirmText() {
    const trimmed = textValue.trim();
    if (!trimmed) return;
    void send({ rawText: trimmed, correctedText: trimmed, confirmedText: trimmed, input: "text" });
    setTextValue("");
  }

  if (sending) {
    return (
      <p role="status" className="text-ink-soft">
        {copy.mic.sending}
      </p>
    );
  }

  if (voice.state === "permission") {
    return <p className="text-ink-soft">{copy.mic.waitingPermission}</p>;
  }

  if (voice.state === "listening") {
    return (
      <div className="flex items-center gap-3">
        <span aria-hidden className="h-4 w-4 animate-pulse rounded-full bg-coral" />
        <Button onClick={voice.stop}>
          <Icon name="stop" className="mr-2" />
          {copy.mic.listening}
        </Button>
      </div>
    );
  }

  if (voice.state === "transcribing") {
    return <p className="text-ink-soft">{copy.mic.transcribing}</p>;
  }

  if (voice.state === "failed") {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-coral-dark">{voice.failReason ?? copy.mic.failed}</p>
        <div className="flex gap-2">
          <Button onClick={voice.start}>{copy.mic.retry}</Button>
          <Button
            variant="secondary"
            onClick={() => {
              voice.cancel();
              setMode("text");
            }}
          >
            {copy.mic.writeInstead}
          </Button>
        </div>
      </div>
    );
  }

  if (voice.state === "confirm") {
    return (
      <div className="flex flex-col gap-2">
        <p className="font-medium text-ink">{copy.mic.confirmTitle}</p>
        <textarea
          value={voice.draftText}
          onChange={(event) => voice.setDraftText(event.target.value)}
          className="min-h-24 rounded-lg border border-wood-light bg-paper p-3 text-lg text-ink outline-none focus:border-leaf-dark"
        />
        {voice.changed.length > 0 ? (
          <div className="flex flex-col gap-1">
            <p className="text-sm text-ink-soft">{copy.mic.confirmHint}</p>
            {voice.changed.map((word) => (
              <button
                key={`${word.start}-${word.original}`}
                type="button"
                onClick={() => voice.revertChangedWord(word)}
                className="w-fit min-h-8 rounded-full border border-wood-light bg-cream px-2 py-0.5 text-sm text-ink underline"
              >
                {word.original} → {word.corrected} (되돌리기)
              </button>
            ))}
          </div>
        ) : null}
        <Button onClick={confirmVoice}>{copy.mic.confirm}</Button>
      </div>
    );
  }

  if (mode === "text") {
    return (
      <div className="flex flex-col gap-2">
        {sendFailed ? <p className="text-coral-dark">{copy.mic.sendFailed}</p> : null}
        <textarea
          value={textValue}
          onChange={(event) => setTextValue(event.target.value)}
          placeholder={copy.mic.textPlaceholder}
          className="min-h-24 rounded-lg border border-wood-light bg-paper p-3 text-lg text-ink outline-none focus:border-leaf-dark"
        />
        <div className="flex justify-between">
          {canUseVoice ? (
            <Button variant="secondary" onClick={() => setMode("choice")}>
              {copy.mic.retry}
            </Button>
          ) : (
            <span />
          )}
          <Button disabled={textValue.trim().length === 0} onClick={confirmText}>
            {copy.mic.textConfirm}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-2">
      <Button onClick={voice.start}>
        <Icon name="mic" className="mr-2" />
        {copy.mic.speak}
      </Button>
      <Button variant="secondary" onClick={() => setMode("text")}>
        <Icon name="pencil" className="mr-2" />
        {copy.mic.writeInstead}
      </Button>
    </div>
  );
}
