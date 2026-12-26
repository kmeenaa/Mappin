"use client";

import { create } from "zustand";

const KEY = "mappin:sfx:muted";

function readMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

// 효과음을 끄고 켜는 설정. 이 기기에만 저장한다.
type SoundState = {
  muted: boolean;
  setMuted: (muted: boolean) => void;
};

export const useSoundStore = create<SoundState>((set) => ({
  muted: false,
  setMuted(muted) {
    try {
      window.localStorage.setItem(KEY, muted ? "1" : "0");
    } catch {
      // 저장하지 못해도 이번 방문에는 적용한다
    }
    set({ muted });
  },
}));

/** 저장된 설정을 읽어 온다. 화면이 그려진 뒤 한 번만 부른다(서버와 첫 화면이 어긋나지 않게). */
export function loadSoundSetting() {
  useSoundStore.setState({ muted: readMuted() });
}
