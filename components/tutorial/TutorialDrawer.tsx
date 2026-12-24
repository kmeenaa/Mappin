"use client";

import { copy } from "@/content/copy";
import type { Card } from "@/lib/types";
import { UnplacedCardList } from "@/components/board/UnplacedCardList";
import { ReadyBar } from "@/components/tutorial/ReadyBar";

type DrawerProps = {
  /** 아직 칠판에 놓지 않은 카드 */
  remaining: string[];
  ratio: number;
};

const noop = () => {};

// TU4~TU6 오른쪽의 카드 서랍. 실제 판서 화면(C2)의 카드 서랍과 같은 모양이고, 아래에 수업 준비 바를 더한다.
export function TutorialDrawer({ remaining, ratio }: DrawerProps) {
  const cards: Card[] = remaining.map((text) => ({ id: `drawer-${text}`, text, memo: null, x: 0, y: 0 }));
  return (
    <aside className="absolute right-5 top-[72px] flex h-[480px] w-[212px] flex-col gap-3 overflow-hidden rounded-[28px] border-2 border-wood-light bg-paper p-4 shadow-[0_10px_24px_rgba(74,51,38,0.22)]">
      <h2 className="font-display text-[20px] text-ink">{copy.board.drawerTitle}</h2>
      <p className="text-[13px] text-ink-soft">{copy.board.unplacedTitle}</p>
      <UnplacedCardList cards={cards} onPlace={noop} />
      <div className="mt-auto">
        <p className="font-display text-[16px] text-ink">{copy.tutorial.note.ready}</p>
        <ReadyBar ratio={ratio} />
      </div>
    </aside>
  );
}

type SummaryProps = {
  /** 지금 뜻을 짚는 줄(0=선, 1=상자, 2=메모). 다 짚었으면 3 */
  lit: number;
  ready: boolean;
};

// TU7의 판서 정리. 선, 상자, 메모가 차례로 빛나며 뜻을 정리하고 "설명하러 가기"가 켜진다. 카드 서랍과 같은 자리에 놓인다.
export function TutorialSummary({ lit, ready }: SummaryProps) {
  return (
    <aside className="absolute right-5 top-[72px] flex h-[480px] w-[212px] flex-col gap-3 overflow-hidden rounded-[28px] border-2 border-wood-light bg-paper p-4 shadow-[0_10px_24px_rgba(74,51,38,0.22)]">
      <h2 className="font-display text-[20px] text-ink">{copy.tutorial.board.summaryTitle}</h2>
      <ul className="flex flex-col gap-3">
        {copy.tutorial.board.summary.map((row, i) => (
          <li key={row.title} className={`rounded-[14px] px-3 py-2.5 transition-colors duration-500 ${i < lit ? "bg-chalk-yellow" : "bg-cream"}`}>
            <p className="font-display text-[18px] text-ink">{row.title}</p>
            <p className="text-[14px] text-ink-soft">{row.caption}</p>
          </li>
        ))}
      </ul>
      <span
        className={`mt-auto flex h-[55px] items-center justify-center rounded-[14px] bg-leaf-dark text-[18px] text-paper transition ${ready ? "" : "opacity-50"}`}
        aria-disabled={!ready}
      >
        {copy.board.next}
      </span>
    </aside>
  );
}
