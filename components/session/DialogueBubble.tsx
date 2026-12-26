"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { copy } from "@/content/copy";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useVoiceInput, type ConfirmedUtterance } from "@/components/session/useVoiceInput";

export type DialogueMessage = {
  id: string;
  speaker: "teacher" | "student";
  text: string;
};

/** 대사창 안에서 아이가 말하거나 글로 쓸 수 있게 한다. 없으면 보기만 한다 */
export type DialogueInput = {
  /** 지금 수업. 서버가 이 수업의 차시에 맞춰 받아 적는다 */
  sessionId: string;
  /** 아이가 이미 쓴 카드/상자/선의 말. 비슷한 소리를 이 목록으로만 바꾼다 (3-6). */
  wordHints: string[];
  voiceAllowed: boolean;
  onConfirmed: (utterance: ConfirmedUtterance) => void;
};

type DialogueBubbleProps = {
  /** 가장 최근 말. 없으면 아무것도 그리지 않는다 */
  message: DialogueMessage | null;
  teacherTag: string;
  studentTag: string;
  /** 글자가 나오는 중이면 true. 학생이 말하는 동안 손을 드는 것처럼 3D 쪽 동작에 쓴다 */
  onTypingChange?: (typing: boolean) => void;
  /** 아이가 말하거나 글을 쓰는 중이면 true (학생이 듣는 자세를 잡는 데 쓴다) */
  onComposeChange?: (composing: boolean) => void;
  /** 선생님(아이)이 한 말 옆에 고치기 연필을 보여준다. 글자가 다 나온 뒤에만 */
  onEdit?: (message: DialogueMessage) => void;
  editLabel?: string;
  input?: DialogueInput;
};

const MAX_MS_PER_CHAR = 40; // 짧은 말은 이 속도로 또박또박
const MAX_TOTAL_MS = 3500; // 긴 말은 이 안에 끝나도록 빨라진다
const MIN_MS_PER_CHAR = 12;

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

// 말이 바뀌면 첫 글자부터 한 글자씩 나타나게 한다. 움직임을 줄인 설정이면 한 번에 보여준다.
export function useTypedLength(id: string | undefined, text: string) {
  const [typed, setTyped] = useState({ id, count: 0 });

  useEffect(() => {
    if (!id) return;
    const chars = Array.from(text).length;
    // 움직임을 줄인 설정이면 바로(다음 틱에) 전부 보여준다.
    if (prefersReducedMotion()) {
      const timer = window.setTimeout(() => setTyped({ id, count: chars }), 0);
      return () => window.clearTimeout(timer);
    }
    const step = Math.max(MIN_MS_PER_CHAR, Math.min(MAX_MS_PER_CHAR, MAX_TOTAL_MS / Math.max(chars, 1)));
    let count = 0;
    const timer = window.setInterval(() => {
      count += 1;
      setTyped({ id, count });
      if (count >= chars) window.clearInterval(timer);
    }, step);
    return () => window.clearInterval(timer);
  }, [id, text]);

  // 새 말로 바뀐 첫 그림에서 이전 말의 글자 수가 남아 보이지 않게 한다.
  return typed.id === id ? typed.count : 0;
}

const TONES = {
  primary: "bg-leaf-dark text-paper",
  soft: "border-2 border-wood-light bg-cream text-wood-dark",
  alert: "bg-coral-dark text-paper",
} as const;

function RoundButton({
  icon,
  label,
  tone,
  disabled,
  onClick,
}: {
  icon: IconName;
  label: string;
  tone: keyof typeof TONES;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-11 w-11 items-center justify-center rounded-full text-[20px] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50 ${TONES[tone]}`}
    >
      <Icon name={icon} />
    </button>
  );
}

// 시안 C3의 대화창: 둥근 말풍선과 비스듬한 이름표. 가장 최근 말 하나를 보여주고, 길면 안에서 넘겨 본다.
// input을 주면 이 안에서 아이가 말하거나(오른쪽 마이크) 글로 쓴다(말풍선을 눌러서).
export function DialogueBubble({ message, teacherTag, studentTag, onTypingChange, onComposeChange, onEdit, editLabel, input }: DialogueBubbleProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<HTMLSpanElement>(null);
  const [writingId, setWritingId] = useState<string | null>(null);
  const [textValue, setTextValue] = useState("");

  const count = useTypedLength(message?.id, message?.text ?? "");
  const typing = message !== null && count < Array.from(message.text).length;
  const writing = message !== null && writingId === message.id;

  const voice = useVoiceInput({
    sessionId: input?.sessionId ?? "",
    wordHints: input?.wordHints ?? [],
    voiceAllowed: input ? input.voiceAllowed : false,
    onFallbackToText: () => setWritingId(message?.id ?? null),
  });

  useEffect(() => {
    onTypingChange?.(typing);
  }, [typing, onTypingChange]);
  useEffect(() => () => onTypingChange?.(false), [onTypingChange]);

  const speakingOrWriting = voice.state === "listening" || writing;
  useEffect(() => {
    onComposeChange?.(speakingOrWriting);
  }, [speakingOrWriting, onComposeChange]);
  useEffect(() => () => onComposeChange?.(false), [onComposeChange]);

  // 쓰이는 글자가 보이는 칸 아래로 내려가면 따라 내려간다.
  useEffect(() => {
    const box = bodyRef.current;
    const marker = markerRef.current;
    if (!box || !marker) return;
    const bottom = marker.offsetTop + marker.offsetHeight;
    if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight;
  }, [count, message?.id]);

  if (!message) return null;

  const composing = writing || voice.state !== "idle";
  const isTeacher = composing || message.speaker === "teacher";
  const letters = Array.from(message.text);
  const shown = letters.slice(0, count).join("");
  const rest = letters.slice(count).join("");

  function submitText() {
    const trimmed = textValue.trim();
    if (!trimmed || !input) return;
    input.onConfirmed({ rawText: trimmed, correctedText: trimmed, confirmedText: trimmed, input: "text" });
    setTextValue("");
    setWritingId(null);
  }

  function startWriting() {
    if (input && message) setWritingId(message.id);
  }

  let body: ReactNode;
  let icons: ReactNode[] = [];

  if (voice.state === "permission") {
    body = <p className="text-ink-soft">{copy.mic.waitingPermission}</p>;
  } else if (voice.state === "listening") {
    body = (
      <p className="flex items-center gap-3 text-ink">
        <span aria-hidden className="h-4 w-4 animate-pulse rounded-full bg-coral" />
        {copy.dialogue.listening}
      </p>
    );
    icons = [<RoundButton key="stop" icon="stop" label={copy.mic.listening} tone="alert" onClick={voice.stop} />];
  } else if (voice.state === "transcribing") {
    body = <p className="text-ink-soft">{copy.mic.transcribing}</p>;
  } else if (voice.state === "failed") {
    body = <p className="text-coral-dark">{voice.failReason ?? copy.mic.failed}</p>;
    icons = [<RoundButton key="mic" icon="mic" label={copy.mic.retry} tone="primary" onClick={voice.start} />];
  } else if (voice.state === "confirm") {
    body = (
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2 text-[14px] text-ink-soft">
          <span>{copy.mic.confirmTitle}</span>
          {voice.changed.map((word) => (
            <button
              key={`${word.start}-${word.original}`}
              type="button"
              onClick={() => voice.revertChangedWord(word)}
              className="rounded-full border border-wood-light bg-cream px-2 text-[13px] text-ink underline"
            >
              {word.original} → {word.corrected} (되돌리기)
            </button>
          ))}
        </div>
        <textarea
          autoFocus
          value={voice.draftText}
          onChange={(event) => voice.setDraftText(event.target.value)}
          aria-label={copy.mic.confirmTitle}
          className="h-[54px] w-full resize-none bg-transparent text-[20px] leading-[1.4] text-ink outline-none"
        />
      </div>
    );
    icons = [
      <RoundButton
        key="check"
        icon="check"
        label={copy.mic.confirm}
        tone="primary"
        disabled={voice.draftText.trim().length === 0}
        onClick={() => input?.onConfirmed(voice.confirm())}
      />,
    ];
  } else if (writing) {
    body = (
      <textarea
        autoFocus
        value={textValue}
        placeholder={copy.mic.textPlaceholder}
        aria-label={copy.mic.textPlaceholder}
        onChange={(event) => setTextValue(event.target.value)}
        onKeyDown={(event) => {
          // 한글을 조합하는 중의 엔터는 보내기가 아니다.
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            submitText();
          }
          if (event.key === "Escape") {
            setTextValue("");
            setWritingId(null);
          }
        }}
        className="h-[78px] w-full resize-none bg-transparent text-[22px] leading-[1.5] text-ink outline-none placeholder:text-ink-soft/70"
      />
    );
    icons = [
      voice.canUseVoice ? <RoundButton key="mic" icon="mic" label={copy.mic.speak} tone="primary" onClick={voice.start} /> : null,
      <RoundButton key="check" icon="check" label={copy.mic.textConfirm} tone="primary" disabled={textValue.trim().length === 0} onClick={submitText} />,
    ].filter(Boolean);
  } else {
    body = (
      <>
        <p aria-hidden className="text-[22px] leading-[1.5] text-ink">
          {shown}
          <span ref={markerRef} />
          {/* 아직 안 나온 글자도 자리는 잡아 두어 줄바꿈이 흔들리지 않게 한다 */}
          <span className="invisible">{rest}</span>
        </p>
        {input && !typing ? (
          <button type="button" onClick={startWriting} className="mt-0.5 font-sans text-[15px] text-ink-soft underline">
            {copy.dialogue.writeHint}
          </button>
        ) : null}
      </>
    );
    icons = [
      onEdit && message.speaker === "teacher" && !typing ? (
        <RoundButton key="edit" icon="pencil" label={editLabel ?? ""} tone="soft" onClick={() => onEdit(message)} />
      ) : null,
      input && voice.canUseVoice ? <RoundButton key="mic" icon="mic" label={copy.mic.speak} tone="primary" onClick={voice.start} /> : null,
    ].filter(Boolean);
  }

  return (
    <div className="relative h-[150px] w-[624px]">
      <div className="absolute top-5 left-0 h-[130px] w-[624px] rounded-[56px] border-[3px] border-cream bg-paper shadow-[0px_4px_12px_0px_#4a332626]" />
      <span
        className="absolute top-[-10px] left-10 -rotate-[4deg] rounded-full bg-leaf px-7 py-2.5 font-display text-[30px] leading-none whitespace-nowrap text-paper"
      >
        {isTeacher ? teacherTag : studentTag}
      </span>
      {/* 화면 낭독기에는 전체 문장을 한 번에 읽어 준다 */}
      <p className="sr-only" role="log" aria-live="polite">
        {message.text}
      </p>
      <div
        ref={bodyRef}
        onClick={() => {
          // 말풍선 아무 데나 눌러도 글을 쓸 수 있다 (버튼, 글상자를 누른 건 제외)
          if (!composing && input) startWriting();
        }}
        className={`absolute top-[54px] left-14 max-h-[82px] w-[440px] overflow-y-auto ${input && !composing ? "cursor-text" : ""}`}
      >
        {body}
      </div>
      {icons.length > 0 ? <div className="absolute top-[63px] right-6 flex items-center gap-2">{icons}</div> : null}
    </div>
  );
}
