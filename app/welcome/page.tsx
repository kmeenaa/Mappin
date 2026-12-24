"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Button } from "@/components/ui/Button";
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
      {/* Figma A8 자리: 교장선생님 y=120, 말풍선 y=470, 쪽 표시 y=640 (1024x768 기준) */}
      <main className="relative z-10 flex-1">
        <div className="absolute top-[120px] left-1/2 flex -translate-x-1/2 flex-col items-center gap-3">
          <Image
            src="/images/guide-sun.svg"
            alt=""
            width={192}
            height={192}
            priority
          />
          <p className="text-[39px] text-wood-dark">{copy.welcome.guideName}</p>
        </div>

        <div
          className="absolute top-[470px] left-1/2 h-[150px] w-full max-w-[640px] -translate-x-1/2 px-4 sm:px-0"
          role="status"
          aria-live="polite"
        >
          <div className="absolute inset-x-0 top-5 h-[130px] rounded-[56px] border-[3px] border-cream bg-paper shadow-[0px_4px_12px_0px_#4a332626]" />
          <span className="absolute top-0 left-11 -rotate-4 rounded-full bg-leaf px-[18px] py-1.5 text-[16px] text-paper">
            {copy.welcome.guideName}
          </span>
          <div className="absolute top-[52px] left-14 w-[calc(100%-7rem)] text-[22px] leading-normal text-ink">
            {copy.welcome.pages[page].split("\n").map((line) => (
              <p key={line} className="leading-[1.5]">
                {line}
              </p>
            ))}
          </div>
          <Image
            src="/images/next-marker.svg"
            alt=""
            width={20}
            height={14}
            className="absolute top-[130px] left-1/2 -translate-x-1/2"
          />
        </div>

        <div
          className="absolute top-[640px] left-1/2 flex -translate-x-1/2 items-center gap-2"
          aria-hidden
        >
          {copy.welcome.pages.map((_, i) => (
            <span
              key={i}
              className={`h-3 rounded-full ${i === page ? "w-7 bg-leaf-dark" : "w-3 bg-wood-light"}`}
            />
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
