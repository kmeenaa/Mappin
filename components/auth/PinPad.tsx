"use client";

import { useEffect } from "react";
import { copy } from "@/content/copy";
import { PIN_LENGTH } from "@/lib/rules/pinRules";

type PinPadProps = {
  value: string;
  onChange: (next: string) => void;
  /** 틀렸을 때 점이 흔들린다 */
  shake?: boolean;
  disabled?: boolean;
};

const ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
];

const keyClass =
  "flex h-14 w-[76px] items-center justify-center rounded-[14px] border-2 border-wood-light bg-cream font-display text-[24px] text-ink shadow-[0px_4px_0px_0px_#e0aa72] transition active:translate-y-[2px] active:shadow-[0px_2px_0px_0px_#e0aa72] disabled:opacity-50";

// A7-1, A7-2 공통: 점 4개와 숫자 키패드. 기기의 숫자 키와 Backspace도 받는다.
export function PinPad({ value, onChange, shake = false, disabled = false }: PinPadProps) {
  function press(digit: string) {
    if (disabled || value.length >= PIN_LENGTH) return;
    onChange(value + digit);
  }
  function erase() {
    if (disabled || value.length === 0) return;
    onChange(value.slice(0, -1));
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") erase();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="flex flex-col items-center gap-6">
      <div
        role="img"
        aria-label={copy.pin.dotsLabel(value.length, PIN_LENGTH)}
        className={`flex gap-[18px] ${shake ? "animate-[pin-shake_0.4s]" : ""}`}
      >
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <span
            key={i}
            className={`h-[22px] w-[22px] rounded-full border-2 ${
              i < value.length ? "border-leaf-dark bg-leaf-dark" : "border-wood-light bg-cream"
            }`}
          />
        ))}
      </div>

      <div role="group" aria-label={copy.pin.keypadLabel} className="flex flex-col gap-2.5">
        {ROWS.map((row) => (
          <div key={row[0]} className="flex gap-2.5">
            {row.map((d) => (
              <button key={d} type="button" className={keyClass} disabled={disabled} onClick={() => press(d)}>
                {d}
              </button>
            ))}
          </div>
        ))}
        <div className="flex gap-2.5">
          <span className="w-[76px]" aria-hidden />
          <button type="button" className={keyClass} disabled={disabled} onClick={() => press("0")}>
            0
          </button>
          <button type="button" className={`${keyClass} !text-[16px]`} disabled={disabled} onClick={erase}>
            {copy.pin.erase}
          </button>
        </div>
      </div>
    </div>
  );
}
