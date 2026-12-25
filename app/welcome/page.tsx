"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Button } from "@/components/ui/Button";
import { TutorialOwl } from "@/components/world/TutorialOwl";
import { SkyBackground } from "@/components/ui/SkyBackground";

// A8. 첫 안내 (docs/screens.md A8). 세 장을 모두 보아야 시작할 수 있고, 다시 들어오면 나오지 않는다.
export default function WelcomePage() {
  const router = useRouter();
  const [childId, setChildId] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const id = await api.getCurrentChildId();
      if (cancelled) return;
      if (!id) {
        router.replace("/profiles");
        return;
      }
      setChildId(id);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleNext() {
    if (page < copy.welcome.pages.length - 1) {
      setPage((p) => p + 1);
      return;
    }
    if (!childId) return;
    await api.markWelcomed(childId);
    router.push("/home");
  }

  if (!childId) return null;

  const isLast = page === copy.welcome.pages.length - 1;

  return (
    <SkyBackground>
      {/* 교장선생님, 대사창, 쪽 표시를 화면 한가운데에 세로로 쌓는다 */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center gap-6 px-4">
        <div className="flex flex-col items-center gap-3">
          <TutorialOwl size={192} fallback={<Image src="/images/guide-sun.svg" alt="" width={192} height={192} priority />} />
          <p className="text-[39px] text-wood-dark">{copy.welcome.guideName}</p>
        </div>

        <div className="relative mt-2 h-[230px] w-full max-w-[760px]" role="status" aria-live="polite">
          <div className="absolute inset-x-0 top-5 h-[210px] rounded-[64px] border-[3px] border-cream bg-paper shadow-[0px_4px_12px_0px_#4a332626]" />
          <span className="absolute top-0 left-14 -rotate-4 rounded-full bg-leaf px-6 py-2 text-[20px] text-paper">{copy.welcome.guideName}</span>
          <div className="absolute top-[56px] left-[72px] flex h-[160px] w-[calc(100%-9rem)] flex-col justify-center text-[28px] leading-normal text-ink">
            {copy.welcome.pages[page].replace(/([.!?])\s+/g, "$1\n").split("\n").map((line) => (
              <p key={line} className="leading-[1.5]">
                {line}
              </p>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2" aria-hidden>
          {copy.welcome.pages.map((_, i) => (
            <span key={i} className={`h-3 rounded-full ${i === page ? "w-7 bg-leaf-dark" : "w-3 bg-wood-light"}`} />
          ))}
        </div>
      </main>

      <div className="fixed right-[30px] bottom-6 z-20">
        <Button onClick={handleNext}>
          {isLast ? copy.welcome.start : copy.welcome.next}
        </Button>
      </div>
    </SkyBackground>
  );
}
