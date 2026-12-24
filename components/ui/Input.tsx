import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  hint?: string;
  hintIcon?: IconName;
  trailing?: ReactNode;
};

// 잘못된 입력은 그 칸 아래에 이유를 보여주고(빨간 테두리), 고치면 바로 사라진다 (docs/screens.md 3-3, A2).
export function Input({ label, error, hint, hintIcon, trailing, id, className = "", ...props }: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  return (
    <div className="flex w-full flex-col gap-2">
      <label htmlFor={inputId} className="text-[15px] text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={`w-full rounded-2xl border-2 bg-paper px-[18px] py-3.5 text-[16px] text-ink outline-none placeholder:text-ink-soft focus:border-leaf-dark ${
            error ? "border-coral-dark" : "border-wood-light"
          } ${trailing ? "pr-20" : ""} ${className}`}
          {...props}
        />
        {trailing ? <div className="absolute inset-y-0 right-3 flex items-center">{trailing}</div> : null}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-[13px] text-coral-dark">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-[13px] text-ink-soft">
          {hintIcon ? <Icon name={hintIcon} className="mr-1" /> : null}
          {hint}
        </p>
      ) : null}
    </div>
  );
}
