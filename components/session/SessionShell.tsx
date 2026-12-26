import type { ReactNode } from "react";
import type { LessonStep } from "@/lib/types";
import type { SaveStatus } from "@/stores/boardStore";
import { copy } from "@/content/copy";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Stage } from "@/components/ui/Stage";
import { StageBackdrop } from "@/components/ui/StageBackdrop";

const LESSON_STEPS: LessonStep[] = ["keywords", "board", "explain", "question", "check", "done"];
// 확인 문제부터는 수업이 끝난 것으로 저장되므로 앞 단계로 되돌아가지 않는다.
const LAST_STEP_WITH_BACK = LESSON_STEPS.indexOf("question");

type SessionShellProps = {
  currentStep: LessonStep;
  saveStatus: SaveStatus;
  onExit: () => void;
  /** 진행 단계에서 이미 지나온 단계를 눌렀을 때. 넘기지 않으면 누를 수 없다 */
  onStepBack?: (step: LessonStep) => void;
  // 시안에서 버튼이 화면 안(노트 등)에 들어 있으면 넘기지 않고 화면이 직접 그린다.
  mainAction?: { label: string; onClick: () => void; disabled?: boolean; reason?: string };
  guideSlot?: ReactNode;
  // "stage": 시안과 같은 1024x768 도화지(배경 풍경 포함). "fluid": 화면 전체를 쓴다(아직 시안 반영 전인 화면).
  layout?: "stage" | "fluid";
  // 시안마다 진행 단계 알약과 교장선생님 자리가 조금 다르다(C1은 가운데, C2는 오른쪽).
  progressClassName?: string;
  guideClassName?: string;
  children: ReactNode;
};

export function SessionShell({
  currentStep,
  saveStatus,
  onExit,
  onStepBack,
  mainAction,
  guideSlot,
  layout = "fluid",
  progressClassName = "right-5",
  guideClassName = "bottom-8 left-8",
  children,
}: SessionShellProps) {
  const currentIndex = LESSON_STEPS.indexOf(currentStep);

  // 시안(C1~C6): 나가기 알약은 왼쪽 위, 진행 단계 알약은 오른쪽 위(위쪽과 같은 거리). 저장 상태 글자는 없다.
  const header = (
    <>
      <button
        type="button"
        onClick={onExit}
        className="absolute left-4 top-4 z-30 rounded-full border-2 border-wood-light bg-paper px-4 py-2 text-[15px] text-wood-dark shadow-[0_4px_10px_rgba(74,51,38,0.15)] transition hover:brightness-95"
      >
        <Icon name="arrow-left" className="mr-1.5" />
        {copy.sessionShell.exit}
      </button>

      <ol
        className={`absolute top-4 z-30 flex items-center gap-1.5 rounded-full border-2 border-wood-light bg-paper px-3.5 py-2 shadow-[0_4px_10px_rgba(74,51,38,0.15)] ${progressClassName}`}
        aria-label="수업 진행 단계"
      >
        {LESSON_STEPS.map((step, index) => (
          <li
            key={step}
            aria-current={step === currentStep ? "step" : undefined}
            className={`rounded-full px-1 py-0.5 font-display text-[13px] whitespace-nowrap ${
              index === currentIndex ? "bg-leaf-dark px-2.5 text-paper" : "text-ink-soft"
            }`}
          >
            {onStepBack && index < currentIndex && currentIndex <= LAST_STEP_WITH_BACK ? (
              <button
                type="button"
                onClick={() => onStepBack(step)}
                aria-label={copy.sessionShell.stepBack(copy.sessionShell.stepLabels[step])}
                className="-mx-1 -my-2.5 rounded-full px-1 py-2.5 text-wood-dark underline decoration-wood-light decoration-2 underline-offset-4 transition hover:text-ink"
              >
                {copy.sessionShell.stepLabels[step]}
              </button>
            ) : (
              copy.sessionShell.stepLabels[step]
            )}
          </li>
        ))}
      </ol>

      {/* 저장이 안 됐을 때만 알린다. 평소에는 보이지 않는다. */}
      {saveStatus === "error" ? (
        <span
          role="status"
          className="absolute right-4 top-16 z-30 rounded-full bg-paper px-3 py-2 text-[13px] text-coral-dark shadow"
        >
          {copy.sessionShell.saveStatus.error}
        </span>
      ) : null}
    </>
  );

  const floatingAction = mainAction ? (
    <div className="absolute bottom-8 right-8 z-30 flex items-center gap-3">
      {mainAction.disabled && mainAction.reason && (
        <span className="rounded-full bg-paper/90 px-3 py-1 text-sm text-ink-soft shadow">{mainAction.reason}</span>
      )}
      <Button onClick={mainAction.onClick} disabled={mainAction.disabled}>
        {mainAction.label}
      </Button>
    </div>
  ) : null;

  // 시안: 교장선생님은 왼쪽 아래 (20, 672)
  const guide = guideSlot ? <div className={`absolute z-30 ${guideClassName}`}>{guideSlot}</div> : null;

  if (layout === "stage") {
    return (
      <Stage>
        <StageBackdrop variant="pattern" />
        {header}
        <main className="absolute inset-0">{children}</main>
        {floatingAction}
        {guide}
      </Stage>
    );
  }

  return (
    <div className="relative flex h-dvh flex-col">
      {header}
      <main className="min-h-0 flex-1">{children}</main>
      {floatingAction}
      {guide}
    </div>
  );
}
