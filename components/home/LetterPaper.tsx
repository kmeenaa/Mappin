"use client";

import { copy } from "@/content/copy";
import { Button } from "@/components/ui/Button";
import type { Letter } from "@/lib/types";

// B5. 편지지: 보낸 친구와 편지글, "닫기"만 둔다.
export function LetterPaper({ letter, onClose }: { letter: Letter; onClose: () => void }) {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-ink/30" role="dialog" aria-modal="true" aria-label={copy.letters.paperFrom(letter.from)}>
      <div className="flex w-[560px] flex-col gap-4 rounded-[22px] border-2 border-wood-light bg-[#fff8e6] px-9 py-8 shadow-[0_10px_24px_rgba(74,51,38,0.35)]">
        <p className="font-display text-xl text-wood-dark">{copy.letters.paperFrom(letter.from)}</p>
        <p className="text-lg leading-8 whitespace-pre-line text-ink">{letter.body}</p>
        <div className="flex justify-end">
          <Button onClick={onClose}>{copy.letters.close}</Button>
        </div>
      </div>
    </div>
  );
}
