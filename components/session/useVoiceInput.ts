"use client";

import { useEffect, useRef, useState } from "react";
import { setMicBusy } from "@/lib/sound/sfx";
import { correctTranscript, type ChangedWord } from "@/lib/rules/voiceCorrection";

const MAX_SEGMENT_SECONDS = 60; // 한 번에 최대 60초. 길어지면 저장하고 이어서 녹음 (docs/screens.md C3).
const MAX_FAILS_BEFORE_TEXT_FIRST = 2; // 2번 실패하면 글 입력을 먼저 보여준다.
const STOP_FALLBACK_MS = 1500; // 그만 말하기를 눌러도 브라우저가 끝을 알리지 않을 때 직접 마무리하는 시간.

export type VoiceState = "idle" | "permission" | "listening" | "transcribing" | "confirm" | "failed";

export type ConfirmedUtterance = {
  rawText: string;
  correctedText: string;
  confirmedText: string;
  input: "voice" | "text";
};

// 표준 lib.dom에는 없는 최소한의 모양만 선언한다.
type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onstart: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
};

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** 음성을 허락했고 이 브라우저가 음성 인식을 지원하는지 */
export function isVoiceAvailable(voiceAllowed: boolean): boolean {
  return voiceAllowed && getSpeechRecognitionCtor() !== null;
}

type Options = {
  /** 아이가 이미 쓴 카드/상자/선의 말. 비슷한 소리를 이 목록으로만 바꾼다 (3-6). */
  wordHints: string[];
  voiceAllowed: boolean;
  /** 마이크를 못 쓰게 됐을 때(허락 거절, 2번 실패) 글 입력으로 넘어가라고 알린다 */
  onFallbackToText: () => void;
};

// 말하기의 상태 흐름. 어떤 모양으로 보여줄지는 쓰는 쪽이 정한다 (MicInput 버튼들, 대사창 아이콘).
export function useVoiceInput({ wordHints, voiceAllowed, onFallbackToText }: Options) {
  const canUseVoice = isVoiceAvailable(voiceAllowed);
  const [state, setState] = useState<VoiceState>("idle");
  const [draftText, setDraftText] = useState("");
  const [changed, setChanged] = useState<ChangedWord[]>([]);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const rawBufferRef = useRef("");
  const failCountRef = useRef(0);
  const segmentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const continueRecordingRef = useRef(false);
  const stopFallbackRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishRef = useRef<(() => void) | null>(null);
  const fallbackRef = useRef(onFallbackToText);
  const hintsRef = useRef(wordHints);

  useEffect(() => {
    fallbackRef.current = onFallbackToText;
    hintsRef.current = wordHints;
  });

  // 마이크가 듣는 동안에는 효과음을 멈춘다. 소리가 음성 인식에 섞이면 안 된다.
  useEffect(() => {
    setMicBusy(state === "permission" || state === "listening" || state === "transcribing");
    return () => setMicBusy(false);
  }, [state]);

  // 화면을 떠날 때 녹음과 타이머를 정리한다.
  useEffect(() => {
    return () => {
      if (segmentTimerRef.current) clearTimeout(segmentTimerRef.current);
      if (stopFallbackRef.current) clearTimeout(stopFallbackRef.current);
      finishRef.current = null;
      recognitionRef.current?.stop();
    };
  }, []);

  function clearSegmentTimer() {
    if (segmentTimerRef.current) clearTimeout(segmentTimerRef.current);
  }

  function clearStopFallback() {
    if (stopFallbackRef.current) clearTimeout(stopFallbackRef.current);
    stopFallbackRef.current = null;
  }

  function scheduleStopFallback() {
    clearStopFallback();
    stopFallbackRef.current = setTimeout(() => finishRef.current?.(), STOP_FALLBACK_MS);
  }

  function giveUpToText() {
    setState("idle");
    fallbackRef.current();
  }

  function start() {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      giveUpToText();
      return;
    }
    setState("permission");
    const recognition = new Ctor();
    recognition.lang = "ko-KR";
    // 말을 멈출 때까지 계속 듣는다. 끝내는 건 아이가 누르는 "그만 말하기"이거나 60초 제한이다.
    recognition.continuous = true;
    recognition.interimResults = true;

    let sessionText = "";
    let ended = false;

    // 이 녹음 한 번을 마무리한다. 몇 번 불려도 한 번만 처리한다.
    function finish() {
      if (ended) return;
      ended = true;
      clearSegmentTimer();
      clearStopFallback();
      if (sessionText.trim()) {
        rawBufferRef.current = rawBufferRef.current ? `${rawBufferRef.current} ${sessionText.trim()}` : sessionText.trim();
      }

      if (continueRecordingRef.current) {
        continueRecordingRef.current = false;
        start();
        return;
      }

      if (!rawBufferRef.current) {
        failCountRef.current += 1;
        if (failCountRef.current >= MAX_FAILS_BEFORE_TEXT_FIRST) giveUpToText();
        else setState("failed");
        return;
      }

      const result = correctTranscript(rawBufferRef.current, hintsRef.current);
      setDraftText(result.correctedText);
      setChanged(result.changed);
      setState("confirm");
    }
    finishRef.current = finish;

    recognition.onstart = () => {
      setState("listening");
      clearSegmentTimer();
      segmentTimerRef.current = setTimeout(() => {
        continueRecordingRef.current = true;
        recognition.stop();
        scheduleStopFallback();
      }, MAX_SEGMENT_SECONDS * 1000);
    };

    recognition.onresult = (event) => {
      sessionText = Array.from(event.results)
        .map((result) => result[0]?.transcript ?? "")
        .join(" ");
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        ended = true;
        clearSegmentTimer();
        clearStopFallback();
        giveUpToText();
      }
      // 그 밖의 오류(말이 없음 등)는 곧 오는 onend에서 "다시 말해줘"로 이어진다.
    };

    recognition.onend = finish;

    recognitionRef.current = recognition;
    recognition.start();
  }

  function stop() {
    // 누르는 즉시 화면이 바뀌어야 한다. 브라우저가 끝났다는 신호를 안 주면 직접 마무리한다.
    setState("transcribing");
    clearSegmentTimer();
    recognitionRef.current?.stop();
    scheduleStopFallback();
  }

  function revertChangedWord(word: ChangedWord) {
    setDraftText((current) => current.replace(word.corrected, word.original));
    setChanged((prev) => prev.filter((w) => w !== word));
  }

  /** 확인한 말을 돌려주고 처음 상태로 돌아간다 */
  function confirm(): ConfirmedUtterance {
    const utterance: ConfirmedUtterance = {
      rawText: rawBufferRef.current,
      correctedText: draftText,
      confirmedText: draftText,
      input: "voice",
    };
    rawBufferRef.current = "";
    setDraftText("");
    setChanged([]);
    setState("idle");
    return utterance;
  }

  /** 말하기를 그만두고 처음 상태로 돌아간다 (실패 뒤 "글로 쓰기" 등) */
  function cancel() {
    rawBufferRef.current = "";
    setDraftText("");
    setChanged([]);
    setState("idle");
  }

  return { canUseVoice, state, draftText, setDraftText, changed, start, stop, revertChangedWord, confirm, cancel };
}
