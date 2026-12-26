import type { ReactNode } from "react";
import { copy } from "@/content/copy";
import { Icon } from "@/components/ui/Icon";
import { Stage } from "@/components/ui/Stage";
import { StageBackdrop } from "@/components/ui/StageBackdrop";

type QuizShellProps = {
  /** copy.quiz.steps 안의 몇 번째 단계인지 (0부터) */
  currentStep: number;
  onExit: () => void;
  children: ReactNode;
};

// 쪽지시험 화면(D2~D5)의 공통 틀. 왼쪽 위 나가기, 오른쪽 위 진행 단계, 자연 배경 (Figma 8:106).
export function QuizShell({ currentStep, onExit, children }: QuizShellProps) {
  return (
    <Stage>
      <StageBackdrop variant="pattern" />
      <button
        type="button"
        onClick={onExit}
        className="absolute left-4 top-4 z-30 rounded-full border-2 border-wood-light bg-paper px-4 py-2 text-[15px] text-wood-dark shadow-[0_4px_10px_rgba(74,51,38,0.15)] transition hover:brightness-95"
      >
        <Icon name="arrow-left" className="mr-1.5" />
        {copy.sessionShell.exit}
      </button>
      <ol
        className="absolute right-5 top-4 z-30 flex items-center gap-1.5 rounded-full border-2 border-wood-light bg-paper px-3.5 py-2 shadow-[0_4px_10px_rgba(74,51,38,0.15)]"
        aria-label={copy.quiz.stepsLabel}
      >
        {copy.quiz.steps.map((label, index) => (
          <li
            key={label}
            aria-current={index === currentStep ? "step" : undefined}
            className={`rounded-full px-1 py-0.5 font-display text-[13px] whitespace-nowrap ${
              index === currentStep ? "bg-leaf-dark px-2.5 text-paper" : "text-ink-soft"
            }`}
          >
            {label}
          </li>
        ))}
      </ol>
      {children}
    </Stage>
  );
}
