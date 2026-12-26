// 가입 흐름의 단계 알약. 수업, 쪽지시험, 튜토리얼과 같이 화면 오른쪽 위에 고정한다.
// 지금 단계는 leaf-dark, 나머지는 ink-soft.
type StepIndicatorProps = {
  steps: readonly string[];
  current: number; // 0-based
};

export function StepIndicator({ steps, current }: StepIndicatorProps) {
  return (
    <ol
      aria-label="가입 진행 단계"
      className="fixed top-4 right-5 z-30 flex items-center gap-1.5 rounded-full border-2 border-wood-light bg-paper px-3.5 py-2 shadow-[0_4px_10px_rgba(74,51,38,0.15)]"
    >
      {steps.map((label, i) => (
        <li
          key={label}
          aria-current={i === current ? "step" : undefined}
          className={`rounded-full px-1 py-0.5 font-display text-[13px] whitespace-nowrap ${
            i === current ? "bg-leaf-dark px-2.5 text-paper" : "text-ink-soft"
          }`}
        >
          {label}
        </li>
      ))}
    </ol>
  );
}
