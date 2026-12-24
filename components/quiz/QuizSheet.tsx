import type { ReactNode } from "react";
import { copy } from "@/content/copy";
import type { QuizItem } from "@/lib/types";

const NOT_LEARNED = "모르겠어요";
const CIRCLED = ["①", "②", "③", "④"];

export type SheetItemState = "blank" | "thinking" | "shown";

export type SheetItemView = {
  item: QuizItem;
  state: SheetItemState;
  /** 채점 결과 (D3). 시험지 왼쪽 빨간 줄 바깥에 O/X로 그린다 */
  mark?: "O" | "X" | null;
  /** 답 옆에 붙는 학생의 말 (D3) */
  bubble?: string;
};

const chipClass: Record<string, string> = {
  short_answer: "bg-cream",
  ox: "bg-sky",
  multiple_choice: "bg-point",
};

function Circled({ on, children }: { on: boolean; children: ReactNode }) {
  return on ? (
    <span className="inline-flex items-center justify-center rounded-full border-2 border-ink px-2.5 py-0.5">{children}</span>
  ) : (
    <span className="px-2.5 py-0.5">{children}</span>
  );
}

// 학생이 풀어 쓴 답. 객관식과 OX는 고른 것에 연필 동그라미를, 주관식은 짧은 글로 쓴다.
function Answer({ view }: { view: SheetItemView }) {
  const { item, state } = view;
  if (state === "blank") return null;
  if (state === "thinking") return <span className="font-display text-[22px] text-wood-dark/70">{copy.quiz.thinkingAnswer}</span>;

  const unknown = item.aiAnswer === NOT_LEARNED;
  const note = unknown ? <span className="ml-4 text-[14px] text-ink-soft">{copy.quiz.notLearned}</span> : null;

  if (item.qtype === "multiple_choice" && item.choices) {
    return (
      <div className="flex items-center gap-4 text-[14px] text-ink">
        {Object.entries(item.choices).map(([key, text]) => (
          <Circled key={key} on={item.aiAnswer === key}>
            {CIRCLED[Number(key) - 1] ?? key} {text}
          </Circled>
        ))}
        {note}
      </div>
    );
  }
  if (item.qtype === "ox") {
    return (
      <div className="flex items-center gap-5 font-display text-[24px] text-ink">
        <Circled on={item.aiAnswer === "O"}>O</Circled>
        <Circled on={item.aiAnswer === "X"}>X</Circled>
        {note}
      </div>
    );
  }
  return (
    <span className={`font-display text-[22px] ${unknown ? "text-ink-soft" : "text-wood-dark"}`}>
      {unknown ? copy.quiz.notLearned : item.aiAnswer}
    </span>
  );
}

type QuizSheetProps = {
  title: string;
  name: string;
  items: SheetItemView[];
  children?: ReactNode;
};

// 노트 모양 시험지 (Figma D2 8:106, D3 8:152). 왼쪽 빨간 세로줄, 52px 간격 가로줄, 문제마다 두 줄을 쓴다.
export function QuizSheet({ title, name, items, children }: QuizSheetProps) {
  return (
    <section
      aria-label={title}
      className="absolute top-[73px] left-[25px] h-[598px] w-[975px] overflow-hidden rounded-[28px] border-2 border-wood-light bg-paper shadow-[0px_14px_28px_0px_#4a332626]"
    >
      {/* 가로줄: 첫 줄은 위에서 120px 자리 */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-[68px] bottom-0 bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_50px,var(--color-cream)_50px,var(--color-cream)_52px)]"
      />
      <div aria-hidden className="absolute top-0 bottom-0 left-[54px] w-0.5 bg-coral" />

      <h1 className="absolute top-[26px] left-[74px] font-display text-[24px] text-ink">{title}</h1>
      {name ? <p className="absolute top-[40px] left-[814px] text-[14px] text-ink-soft">{copy.quiz.nameLabel(name)}</p> : null}

      <ol className="absolute top-[68px] left-0 w-full">
        {items.map((view, index) => (
          <li key={view.item.itemId} className="relative h-[104px]">
            {view.mark ? (
              <span
                aria-label={view.mark === "O" ? copy.quiz.result.correct : copy.quiz.result.wrong}
                className="absolute top-[26px] left-[6px] w-[40px] text-center font-display text-[44px] leading-none text-coral-dark"
              >
                {view.mark}
              </span>
            ) : null}
            <div className="flex h-[52px] items-end gap-3 pb-[6px] pl-[74px] text-[16px] text-ink">
              <span>
                {index + 1}. {view.item.prompt}
              </span>
              <span className={`mb-0.5 rounded-full px-2.5 py-[2px] text-[11px] ${chipClass[view.item.qtype] ?? "bg-cream"}`}>
                {copy.quiz.qtypeLabel[view.item.qtype]}
              </span>
            </div>
            <div className="flex h-[52px] items-center gap-4 pl-[94px]">
              <Answer view={view} />
              {view.bubble ? (
                <span className="rounded-full bg-sky px-3 py-1 text-[12px] text-ink">{view.bubble}</span>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      {children}
    </section>
  );
}
