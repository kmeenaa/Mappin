"use client";

import { useId, useRef, useState } from "react";

type CardInputProps = {
  label: string;
  placeholder: string;
  onAdd: (text: string) => void;
  // "note": 선생님 노트의 점선 알약 입력칸(시안 C1). 라벨은 화면 읽기용으로만 둔다.
  variant?: "default" | "note" | "drawer";
};

// 입력 후 엔터로 카드가 생긴다. 1~12자, 앞뒤 빈칸은 지운다 (docs/screens.md C1, K1).
// 한글 입력 중(IME 조합 중) 엔터를 눌러도 카드가 두 번 생기지 않아야 한다.
export function CardInput({ label, placeholder, onAdd, variant = "default" }: CardInputProps) {
  const [value, setValue] = useState("");
  const composingRef = useRef(false);
  const inputId = useId();

  function submit() {
    const trimmed = value.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setValue("");
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className={variant === "note" || variant === "drawer" ? "sr-only" : "text-base font-medium text-ink"}>
        {label}
      </label>
      <input
        id={inputId}
        value={value}
        placeholder={placeholder}
        maxLength={12}
        onChange={(event) => setValue(event.target.value)}
        onCompositionStart={() => {
          composingRef.current = true;
        }}
        onCompositionEnd={() => {
          composingRef.current = false;
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          if (composingRef.current || event.nativeEvent.isComposing) return;
          event.preventDefault();
          submit();
        }}
        className={
          variant === "drawer"
            ? "h-11 w-full rounded-[10px] border-2 border-wood-light bg-paper px-2.5 text-[15px] text-ink outline-none placeholder:text-ink-soft focus:border-leaf-dark"
            : variant === "note"
            ? "min-h-11 rounded-full border-2 border-dashed border-wood-light bg-cream px-5 py-3.5 text-[16px] text-ink outline-none placeholder:text-ink-soft focus:border-leaf-dark"
            : "min-h-11 rounded-lg border border-wood-light bg-paper px-3 text-lg text-ink outline-none focus:border-leaf-dark"
        }
      />
    </div>
  );
}
