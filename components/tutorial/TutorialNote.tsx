"use client";

import { copy } from "@/content/copy";
import type { TutorialLesson } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { NOTE_CARD_CLASS, NOTE_INPUT_CLASS, NoteBook } from "@/components/session/NoteBook";
import { ReadyBar } from "@/components/tutorial/ReadyBar";

type TutorialNoteProps = {
  lesson: TutorialLesson;
  /** 지금까지 만든 카드 */
  cards: string[];
  /** 입력칸에 쓰고 있는 낱말(없으면 안내 문구) */
  typing: string;
  ratio: number;
  /** 등불 선을 넘어 수업 준비가 끝남 */
  ready: boolean;
};

// 아래 대화창 자리를 남기려고 실제 노트(912×588)를 줄여서 가운데에 놓는다. 모양은 실제 노트와 같다.
const SCALE = 0.82;
const TRANSFORM = `translate(${(1024 - 912 * SCALE) / 2}px, 62px) scale(${SCALE}) translate(-56px, -58px)`;

// 튜토리얼 TU2, TU3의 선생님 노트. 실제 노트 화면(C1)과 같은 NoteBook을 쓰고, 보기만 한다.
export function TutorialNote({ lesson, cards, typing, ratio, ready }: TutorialNoteProps) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10" style={{ transformOrigin: "0 0", transform: TRANSFORM }}>
      <NoteBook
        todayQuestion={lesson.todayQuestion}
        pageRange={lesson.pageRange}
        leftExtra={
          <div>
            <p className="font-display text-[18px] text-ink">{copy.tutorial.note.ready}</p>
            <div className="mt-1">
              <ReadyBar ratio={ratio} sparkle={ready} />
            </div>
            {ready ? (
              <span className="tutorial-motion mt-1 inline-block rounded-full bg-meadow px-3 py-1 text-[14px] text-ink" style={{ animation: "tutorial-pop 0.4s both ease-out" }}>
                {copy.tutorial.note.readyDone}
              </span>
            ) : null}
          </div>
        }
        rightPage={
          <>
            <div className={NOTE_INPUT_CLASS}>
              {typing ? (
                <>
                  {typing}
                  <span aria-hidden className="ml-px inline-block w-px animate-pulse bg-ink">&nbsp;</span>
                </>
              ) : (
                <span className="text-ink-soft">{copy.keywords.inputPlaceholder}</span>
              )}
            </div>
            <h2 className="font-display text-[18px] text-ink">{copy.keywords.cardCount(cards.length)}</h2>
            <ul className="flex flex-wrap gap-[10px]" aria-label="쓴 카드 목록">
              {cards.map((card) => (
                <li key={card} className={`tutorial-motion ${NOTE_CARD_CLASS}`} style={{ animation: "tutorial-pop 0.35s both ease-out" }}>
                  {card}
                </li>
              ))}
            </ul>
          </>
        }
        footer={
          <Button disabled={!ready} tabIndex={-1} className="h-[55px] shrink-0">
            {copy.keywords.next}
          </Button>
        }
      />
    </div>
  );
}
