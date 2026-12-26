"use client";

import { useEffect, useState } from "react";
import { skyLook, type SkyLook } from "@/lib/rules/timeOfDay";
import { useTimeStore } from "@/stores/timeStore";

function nowHour(): number {
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
}

// 지금 시각(또는 개발자 모드가 정한 시각)에 맞는 하늘색과 조명색. 1분마다 다시 본다.
export function useSkyLook(): SkyLook {
  const devHour = useTimeStore((s) => s.devHour);
  const [hour, setHour] = useState(12);
  useEffect(() => {
    const tick = () => setHour(nowHour());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, []);
  return skyLook(devHour ?? hour);
}
