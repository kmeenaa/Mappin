"use client";

import { useEffect } from "react";
import { loadSoundSetting, useSoundStore } from "@/stores/soundStore";

// 배경 음악: 홈과 단원 지도에서만 틀고, 두 화면을 오갈 때는 끊기지 않게 이어 간다 (docs/screens.md 3-9).
// 브라우저는 사용자가 한 번 누르기 전에는 소리를 막으므로, 막히면 첫 터치 때 다시 시도한다.
const SRC = "/sounds/bgm.mp3";
const VOLUME = 0.22;
const FADE_IN_MS = 1500;
const FADE_OUT_MS = 600;
const LEAVE_DELAY_MS = 400; // 다른 음악 화면으로 바로 넘어가면 끊지 않는다

let audio: HTMLAudioElement | null = null;
let users = 0;
let leaveTimer: ReturnType<typeof setTimeout> | null = null;
let fadeTimer: ReturnType<typeof setInterval> | null = null;
let settingLoaded = false;
let unlockBound = false;

function getAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (!audio) {
    audio = new Audio(SRC);
    audio.loop = true;
    audio.preload = "auto";
    audio.volume = 0;
  }
  return audio;
}

function clearFade() {
  if (fadeTimer) {
    clearInterval(fadeTimer);
    fadeTimer = null;
  }
}

function fadeTo(el: HTMLAudioElement, target: number, ms: number, done?: () => void) {
  clearFade();
  const from = el.volume;
  const start = Date.now();
  fadeTimer = setInterval(() => {
    const t = Math.min((Date.now() - start) / ms, 1);
    el.volume = from + (target - from) * t;
    if (t >= 1) {
      clearFade();
      done?.();
    }
  }, 50);
}

function bindUnlock() {
  if (unlockBound || typeof window === "undefined") return;
  unlockBound = true;
  const retry = () => {
    window.removeEventListener("pointerdown", retry);
    unlockBound = false;
    sync();
  };
  window.addEventListener("pointerdown", retry);
}

/** 켜져야 하는 상태(화면이 있고 음소거가 아님)에 맞춰 재생·정지를 맞춘다 */
function sync() {
  const el = getAudio();
  if (!el) return;
  const shouldPlay = users > 0 && !useSoundStore.getState().muted;
  if (shouldPlay) {
    if (!el.paused) {
      fadeTo(el, VOLUME, FADE_IN_MS);
      return;
    }
    el.play().then(
      () => fadeTo(el, VOLUME, FADE_IN_MS),
      () => bindUnlock(),
    );
  } else if (!el.paused) {
    fadeTo(el, 0, FADE_OUT_MS, () => el.pause());
  }
}

/** 홈, 단원 지도 화면에서 부른다. 이 화면이 떠 있는 동안 배경 음악이 흐른다 */
export function useBgm() {
  const muted = useSoundStore((state) => state.muted);

  useEffect(() => {
    if (!settingLoaded) {
      settingLoaded = true;
      loadSoundSetting();
    }
    users += 1;
    if (leaveTimer) {
      clearTimeout(leaveTimer);
      leaveTimer = null;
    }
    sync();
    return () => {
      users -= 1;
      if (users > 0) return;
      leaveTimer = setTimeout(() => {
        leaveTimer = null;
        sync();
      }, LEAVE_DELAY_MS);
    };
  }, []);

  useEffect(() => {
    sync();
  }, [muted]);
}
