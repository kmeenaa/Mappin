"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import type { Letter } from "@/lib/types";
import { Stage } from "@/components/ui/Stage";
import { StageBackdrop } from "@/components/ui/StageBackdrop";
import { BackPill } from "@/components/ui/BackPill";
import { LetterPaper } from "@/components/home/LetterPaper";

function formatDate(isoDate: string): string {
  const [, month, day] = isoDate.split("-");
  return `${Number(month)}월 ${Number(day)}일`;
}

// B5. 편지함 (docs/screens.md B5). 받은 편지를 날짜순으로 다시 볼 수 있다.
export default function LettersPage() {
  const router = useRouter();
  const [letters, setLetters] = useState<Letter[] | null>(null);
  const [open, setOpen] = useState<Letter | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const childId = await api.getCurrentChildId();
      if (!childId) {
        router.replace("/profiles");
        return;
      }
      const list = await api.getLetters(childId);
      if (!cancelled) setLetters([...list].sort((a, b) => a.arrivedOn.localeCompare(b.arrivedOn)));
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  function close() {
    if (open && !open.readAt) {
      const letter = open;
      void api.markLetterRead(letter.id);
      setLetters((list) => list?.map((l) => (l.id === letter.id ? { ...l, readAt: new Date().toISOString() } : l)) ?? list);
    }
    setOpen(null);
  }

  if (!letters) return null;

  return (
    <Stage className="bg-sky">
      <StageBackdrop variant="pattern" />
      <BackPill label={copy.letters.back} onClick={() => router.push("/mypage")} />
      <button
        type="button"
        onClick={() => router.push("/home")}
        className="absolute top-4 left-[148px] z-20 rounded-full border-2 border-wood-light bg-paper px-4 py-2 text-[15px] text-wood-dark shadow-[0px_4px_10px_0px_#4a332626] hover:brightness-95"
      >
        {copy.letters.home}
      </button>
      <main className="absolute top-[72px] left-1/2 flex w-[560px] -translate-x-1/2 flex-col gap-4">
        <h1 className="font-display text-3xl text-ink">{copy.letters.title}</h1>
        {letters.length === 0 ? (
          <p className="rounded-[18px] bg-paper px-5 py-4 text-lg text-ink-soft">{copy.letters.empty}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {letters.map((letter) => (
              <li key={letter.id}>
                <button
                  type="button"
                  onClick={() => setOpen(letter)}
                  className="flex w-full items-center justify-between rounded-[18px] border-2 border-wood-light bg-paper px-5 py-4 text-left text-lg text-ink transition hover:brightness-95"
                >
                  <span className="font-display">{copy.letters.paperFrom(letter.from)}</span>
                  <span className="text-base text-ink-soft">{formatDate(letter.arrivedOn)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>
      {open ? <LetterPaper letter={open} onClose={close} /> : null}
    </Stage>
  );
}
