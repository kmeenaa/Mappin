import type { ButtonHTMLAttributes } from "react";
import { playSfx } from "@/lib/sound/sfx";

type ButtonVariant = "primary" | "secondary" | "soft";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  reason?: string;
  fullWidth?: boolean;
};

const variantClass: Record<ButtonVariant, string> = {
  primary: "bg-leaf-dark text-paper hover:brightness-110",
  secondary: "bg-paper text-wood-dark border-2 border-wood-dark hover:brightness-95",
  soft: "bg-cream text-ink hover:brightness-95",
};

export function Button({
  variant = "primary",
  reason,
  fullWidth = false,
  className = "",
  disabled,
  children,
  onClick,
  ...props
}: ButtonProps) {
  return (
    <span className={`items-center gap-2 ${fullWidth ? "flex w-full" : "inline-flex"}`}>
      <button
        type="button"
        disabled={disabled}
        aria-disabled={disabled}
        className={`flex h-14 items-center justify-center rounded-[14px] px-6 text-lg transition disabled:cursor-not-allowed disabled:opacity-50 ${
          fullWidth ? "w-full" : ""
        } ${variantClass[variant]} ${className}`}
        {...props}
        onClick={(event) => {
          playSfx("click");
          onClick?.(event);
        }}
      >
        {children}
      </button>
      {disabled && reason ? (
        <span className="text-sm text-ink-soft" role="status">
          {reason}
        </span>
      ) : null}
    </span>
  );
}
