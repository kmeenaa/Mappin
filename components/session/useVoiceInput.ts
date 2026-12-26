"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { setMicBusy } from "@/lib/sound/sfx";
import { joinHeard, moveChanges, revertChange, type ChangedWord, type HeardText } from "@/lib/rules/heardText";

const MAX_SEGMENT_SECONDS = 60; // 녹음 한 개는 최대 60초. 길어지면 끊고 바로 이어서 녹음 (docs/screens.md C3).
const MAX_FAILS_BEFORE_TEXT_FIRST = 2; // 2번 실패하면 글 입력을 먼저 보여준다.
const NOTHING_HEARD: HeardText = { rawText: "", text: "", changes: [] };

export type VoiceState = "idle" | "permission" | "listening" | "transcribing" | "confirm" | "failed";

export type ConfirmedUtterance = {
  rawText: string;
  correctedText: string;
  confirmedText: string;
  input: "voice" | "text";
};

/** 음성을 허락했고 이 브라우저가 녹음을 지원하는지 */
export function isVoiceAvailable(voiceAllowed: boolean): boolean {
  return (
    voiceAllowed &&
    typeof window !== "undefined" &&
    typeof window.MediaRecorder !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function"
  );
}

type Options = {
  /** 지금 수업. 서버가 이 수업의 차시에 맞춰 받아 적는다 */
  sessionId: string;
  /** 아이가 이미 쓴 카드/상자/선의 말. 비슷한 소리를 이 목록으로만 바꾼다 (3-6). */
  wordHints: string[];
  voiceAllowed: boolean;
  /** 마이크를 못 쓰게 됐을 때(허락 거절, 2번 실패) 글 입력으로 넘어가라고 알린다 */
  onFallbackToText: () => void;
};

function turnOff(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop());
}

// 마이크 하나로 이어서 녹음한다. 60초마다 새 조각을 만들고, 소리는 글로 바꾼 뒤 남기지 않는다.
class Recording {
  private parts: Promise<Blob>[] = [];
  private recorder: MediaRecorder;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private stream: MediaStream) {
    this.recorder = this.startPart();
  }

  private startPart(): MediaRecorder {
    const recorder = new MediaRecorder(this.stream);
    const chunks: Blob[] = [];
    this.parts.push(
      new Promise((resolve) => {
        recorder.ondataavailable = (event) => chunks.push(event.data);
        recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType }));
      }),
    );
    recorder.start();
    this.timer = setTimeout(() => {
      // 새 조각을 먼저 시작해서 사이의 말이 빠지지 않게 한다
      const previous = this.recorder;
      this.recorder = this.startPart();
      previous.stop();
    }, MAX_SEGMENT_SECONDS * 1000);
    return recorder;
  }

  /** 녹음을 끝내고 마이크를 끈 뒤 조각들을 돌려준다 */
  async finish(): Promise<Blob[]> {
    clearTimeout(this.timer);
    if (this.recorder.state !== "inactive") this.recorder.stop();
    turnOff(this.stream);
    return Promise.all(this.parts);
  }
}

// 말하기의 상태 흐름. 어떤 모양으로 보여줄지는 쓰는 쪽이 정한다 (MicInput 버튼들, 대사창 아이콘).
export function useVoiceInput({ sessionId, wordHints, voiceAllowed, onFallbackToText }: Options) {
  const canUseVoice = isVoiceAvailable(voiceAllowed);
  const [state, setState] = useState<VoiceState>("idle");
  const [heard, setHeard] = useState<HeardText>(NOTHING_HEARD);
  const [draft, setDraft] = useState<{ text: string; changed: ChangedWord[] }>({ text: "", changed: [] });
  /** 서버가 알려준 실패 이유. 없으면 화면의 기본 문구를 쓴다 */
  const [failReason, setFailReason] = useState<string | null>(null);

  const recordingRef = useRef<Recording | null>(null);
  const failCountRef = useRef(0);
  // 말하기를 시작하거나 그만둘 때마다 올린다. 번호가 달라졌으면 늦게 온 결과를 버린다.
  const turnRef = useRef(0);

  // 마이크가 듣는 동안에는 효과음을 멈춘다. 소리가 음성 인식에 섞이면 안 된다.
  useEffect(() => {
    setMicBusy(state === "permission" || state === "listening" || state === "transcribing");
    return () => setMicBusy(false);
  }, [state]);

  // 화면을 떠날 때 마이크를 끄고, 아직 안 온 결과는 버린다.
  useEffect(() => {
    return () => {
      turnRef.current += 1;
      void recordingRef.current?.finish();
      recordingRef.current = null;
    };
  }, []);

  function giveUpToText() {
    setState("idle");
    onFallbackToText();
  }

  function fail(reason: string | null) {
    failCountRef.current += 1;
    setFailReason(reason);
    if (failCountRef.current >= MAX_FAILS_BEFORE_TEXT_FIRST) giveUpToText();
    else setState("failed");
  }

  async function start() {
    turnRef.current += 1;
    const turn = turnRef.current;
    setState("permission");
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (turn !== turnRef.current) {
        turnOff(stream);
        return;
      }
      recordingRef.current = new Recording(stream);
      setState("listening");
    } catch {
      // 허락하지 않았거나, 마이크가 없거나, 녹음을 시작하지 못했다
      if (stream) turnOff(stream);
      if (turn === turnRef.current) giveUpToText();
    }
  }

  async function stop() {
    const recording = recordingRef.current;
    if (!recording) return;
    recordingRef.current = null;
    const turn = turnRef.current;
    setState("transcribing");
    try {
      const parts = await recording.finish();
      const result = joinHeard(
        await Promise.all(parts.map((audio) => api.transcribe({ sessionId, audio, words: wordHints }))),
      );
      if (turn !== turnRef.current) return;
      if (!result.text) {
        fail(null);
        return;
      }
      setHeard(result);
      setDraft({ text: result.text, changed: result.changes });
      setState("confirm");
    } catch (error) {
      if (turn === turnRef.current) fail(error instanceof Error ? error.message : null);
    }
  }

  function setDraftText(text: string) {
    setDraft((current) => ({ text, changed: moveChanges(current.text, text, current.changed) }));
  }

  function revertChangedWord(word: ChangedWord) {
    setDraft((current) => {
      const { text, changes } = revertChange(current.text, current.changed, word);
      return { text, changed: changes };
    });
  }

  function reset() {
    turnRef.current += 1;
    setHeard(NOTHING_HEARD);
    setDraft({ text: "", changed: [] });
    setState("idle");
  }

  /** 확인한 말을 돌려주고 처음 상태로 돌아간다 */
  function confirm(): ConfirmedUtterance {
    reset();
    return { rawText: heard.rawText, correctedText: heard.text, confirmedText: draft.text, input: "voice" };
  }

  return {
    canUseVoice,
    state,
    failReason,
    draftText: draft.text,
    setDraftText,
    changed: draft.changed,
    start,
    stop,
    revertChangedWord,
    confirm,
    /** 말하기를 그만두고 처음 상태로 돌아간다 (실패 뒤 "글로 쓰기" 등) */
    cancel: reset,
  };
}
