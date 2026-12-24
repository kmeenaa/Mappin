// 가입 흐름의 단계 알약. 지난 단계는 meadow, 지금 단계는 leaf-dark, 남은 단계는 cream (Figma 가입과시작 시안).
type StepIndicatorProps = {
  steps: readonly string[];
  current: number; // 0-based
};

export function StepIndicator({ steps, current }: StepIndicatorProps) {
  return (
    <ol className="flex items-start gap-1.5">
      {steps.map((label, i) => (
        <li
          key={label}
          aria-current={i === current ? "step" : undefined}
          className={`rounded-full px-2.5 py-[3px] text-[12px] whitespace-nowrap ${
            i === current ? "bg-leaf-dark text-paper" : i < current ? "bg-meadow text-ink" : "bg-cream text-ink"
          }`}
        >
          {label}
        </li>
      ))}
    </ol>
  );
}
