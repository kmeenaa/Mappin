import { create } from "zustand";

// 개발자 모드에서 정한 시각(0~24). null이면 지금 시각을 쓴다. 개발 서버에서만 값이 생긴다.
const KEY = "mappin:dev:hour";

function load(): number | null {
  if (typeof window === "undefined" || process.env.NODE_ENV !== "development") return null;
  const raw = window.localStorage.getItem(KEY);
  const n = raw === null ? NaN : Number(raw);
  return Number.isFinite(n) ? n : null;
}

type TimeState = { devHour: number | null; setDevHour: (hour: number | null) => void };

export const useTimeStore = create<TimeState>((set) => ({
  devHour: load(),
  setDevHour: (hour) => {
    if (typeof window !== "undefined") {
      if (hour === null) window.localStorage.removeItem(KEY);
      else window.localStorage.setItem(KEY, String(hour));
    }
    set({ devHour: hour });
  },
}));
