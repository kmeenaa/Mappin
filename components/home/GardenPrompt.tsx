"use client";

import { useEffect } from "react";
import { copy } from "@/content/copy";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useTypedLength } from "@/components/session/DialogueBubble";
import { TutorialOwl } from "@/components/world/TutorialOwl";
import { HOME_PLANTER } from "@/components/world/villageHomeLayout";

const GIVE_UP_MS = 10000; // 누르지 않고 이만큼 지나면 닫힌다 (B2)

type GardenPromptProps = {
  /** 교장선생님이 하는 말 */
  line: string;
  /** 물을 주는 중이면 버튼을 잠근다 */
  busy: boolean;
  /** 물뿌리개 버튼을 보여 주는가 (꽃이 핀 알림만 남길 때는 숨긴다) */
  canWater: boolean;
  onWater: () => void;
  onClose: () => void;
};

// B2. 화단 물 주기: 홈 위에 겹쳐 뜨는 짧은 안내. 아래에는 교장선생님과 말, 화단 위에는 큰 물뿌리개 버튼과 작은 "나중에".
export function GardenPrompt({ line, busy, canWater, onWater, onClose }: GardenPromptProps) {
  const typed = useTypedLength(line, line);
  const shown = Array.from(line).slice(0, typed).join("");

  useEffect(() => {
    if (!canWater || busy) return;
    const timer = window.setTimeout(onClose, GIVE_UP_MS);
    return () => window.clearTimeout(timer);
  }, [canWater, busy, onClose]);

  return (
    // 이 창이 떠 있는 동안 아래의 오늘 할 일 카드 같은 것은 눌리지 않는다
    <div className="absolute inset-0 z-40">
      {/* 어두워지는 막은 도화지 밖 좌우 여백까지 덮어 색 차이가 생기지 않게 한다 */}
      <div aria-hidden className="absolute bg-ink/10" style={{ left: -3000, top: -3000, width: 7024, height: 6768 }} />
      {canWater ? (
        <div className="absolute flex items-center gap-3" style={{ left: HOME_PLANTER.at.x - 150, top: HOME_PLANTER.at.y - 130 }}>
          <button
            type="button"
            disabled={busy}
            onClick={onWater}
            className="flex h-20 items-center gap-2 rounded-full border-2 border-wood-dark bg-leaf-dark px-7 text-2xl font-display text-paper shadow-[0_6px_14px_rgba(74,51,38,0.3)] transition hover:brightness-110 disabled:opacity-60"
          >
            <Icon name="drop" className="h-7 w-7" />
            {copy.homeB0.garden.waterButton}
          </button>
          <Button variant="soft" disabled={busy} className="h-10 px-4 text-base" onClick={onClose}>
            {copy.homeB0.garden.later}
          </Button>
        </div>
      ) : null}

      <div className="pointer-events-none absolute bottom-6 left-6 z-10 flex items-end gap-3">
        <TutorialOwl size={110} fallback={null} />
      </div>
      <div className="absolute bottom-6 left-[150px] w-[520px] rounded-[20px] border-2 border-wood-light bg-paper px-5 py-4 shadow-[0_4px_10px_rgba(74,51,38,0.15)]">
        <span className="absolute -top-6 left-4 rounded-full bg-wood-dark px-5 py-1 text-[26px] leading-none font-display text-paper">
          {copy.tutorial.owlTag}
        </span>
        <p className="text-lg leading-snug text-ink" aria-live="polite">
          {shown}
        </p>
      </div>
    </div>
  );
}
