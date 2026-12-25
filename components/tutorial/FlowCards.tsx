"use client";

import Image from "next/image";
import { copy } from "@/content/copy";
import { Icon, type IconName } from "@/components/ui/Icon";

const ICONS: (IconName | "sprout")[] = ["notebook", "crayon", "mic", "check", "sprout"];
const ICON_COLORS = ["text-sun", "text-coral", "text-ink-soft", "text-leaf-dark", ""];

// TU1: 한 차시의 순서를 다섯 칸으로 보여준다. 물 주기는 없고, 수업을 마치면 단원 숲에 새싹이 돋는다고만 보여 준다.
export function FlowCards() {
  return (
    <ol className="absolute top-[200px] left-5 z-10 flex w-[984px] items-center justify-between" aria-label="수업 흐름">
      {copy.tutorial.flow.map((item, i) => (
        <li key={item.title} className="contents">
          <div
            className="tutorial-motion flex w-40 flex-col items-center gap-1 rounded-[22px] border-2 border-wood-light bg-paper px-4 py-5 text-center shadow-[0_8px_18px_rgba(74,51,38,0.18)]"
            style={{ animation: `tutorial-pop 0.5s ${i * 0.35}s both ease-out` }}
          >
            <span className="flex h-10 items-center justify-center text-[36px]">
              {ICONS[i] === "sprout" ? (
                <Image src="/images/note-sprout.svg" alt="" width={46} height={32} />
              ) : (
                <Icon name={ICONS[i] as IconName} className={ICON_COLORS[i]} />
              )}
            </span>
            <span className="font-display text-[19px] text-ink">{item.title}</span>
            <span className="text-[13px] leading-tight text-ink-soft">{item.caption}</span>
          </div>
          {i < copy.tutorial.flow.length - 1 ? (
            <span
              aria-hidden
              className="tutorial-motion font-display text-[26px] text-wood-dark"
              style={{ animation: `tutorial-pop 0.4s ${i * 0.35 + 0.2}s both ease-out` }}
            >
              →
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
