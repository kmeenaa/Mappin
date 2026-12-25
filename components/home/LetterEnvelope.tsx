"use client";

import Image from "next/image";
import { copy } from "@/content/copy";
import { Button } from "@/components/ui/Button";

// B5. 도착한 편지: 지도 위로 편지 봉투가 떨어진다. 누르면 편지지가 펼쳐진다.
// 봉투가 떠 있는 동안 아래의 오늘 할 일 카드 같은 것은 눌리지 않는다.
export function LetterEnvelope({ onOpen, onLater }: { onOpen: () => void; onLater: () => void }) {
  return (
    <div className="absolute inset-0 z-40 bg-ink/10">
      <div className="absolute top-[260px] left-1/2 flex -translate-x-1/2 flex-col items-center gap-4">
        <button type="button" aria-label={copy.letters.envelopeAria} onClick={onOpen} className="letter-drop transition hover:brightness-105">
          <Image src="/images/map/letter-envelope.svg" alt="" width={168} height={118} />
        </button>
        <Button variant="soft" className="h-10 px-4 text-base" onClick={onLater}>
          {copy.letters.later}
        </Button>
      </div>
    </div>
  );
}
