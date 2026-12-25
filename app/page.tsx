"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Button } from "@/components/ui/Button";
import { StartCast } from "@/components/world/StartCast";
import { Logo } from "@/components/ui/Logo";
import { SkyBackground } from "@/components/ui/SkyBackground";

export default function StartPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loggedIn = await api.isLoggedIn();
      if (cancelled) return;
      if (loggedIn) {
        router.replace("/profiles");
        return;
      }
      setChecking(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (checking) return null;

  return (
    <SkyBackground>
      <main className="z-10 flex flex-1 flex-col items-center justify-center p-6">
        {/* 시작 카드: 칠판 모양(나무 틀 → 안쪽 틀 → 초록 칠판 면, 아래에 분필 받침과 분필, 지우개) */}
        <div className="relative w-full max-w-[640px] rounded-[40px] bg-wood p-2 pb-9 drop-shadow-[0_16px_16px_rgba(74,51,38,0.32)]">
          <div className="rounded-[34px] bg-wood-light p-2">
            <div className="flex flex-col items-center gap-9 rounded-[28px] bg-board p-9">
              {/* 타이틀 */}
              <h1 className="my-2">
                <Logo name={copy.start.serviceName} size={80} />
              </h1>

              {/* 버튼 영역: 세 버튼이 같은 크기로 같은 간격을 두고 한 줄에 선다 */}
              <div className="grid w-full grid-cols-3 gap-3">
                <Button fullWidth className="bg-chalk-yellow! px-0 whitespace-nowrap text-ink! hover:brightness-95" onClick={() => router.push("/opening")}>
                  {copy.start.newHere}
                </Button>
                <Button fullWidth variant="secondary" className="px-0 whitespace-nowrap" onClick={() => router.push("/login")}>
                  {copy.start.guardianLogin}
                </Button>
                <Button fullWidth variant="secondary" className="px-0 whitespace-nowrap" onClick={() => router.push("/child-login")}>
                  {copy.start.childLogin}
                </Button>
              </div>

              {/* 동물 학생 6종 */}
              <div className="relative h-[130px] w-[568px] max-w-full">
                <StartCast
                  size={{ width: 568, height: 130 }}
                  fallback={<Image src="/images/student-face.svg" alt="" width={120} height={120} className="mx-auto" />}
                />
              </div>
            </div>
          </div>

          {/* 분필 받침, 분필, 지우개 (장식) */}
          <div aria-hidden className="pointer-events-none absolute right-12 bottom-2 left-12 h-[18px] rounded-[9px] bg-wood-dark" />
          {[
            { left: 56, color: "bg-chalk", rotate: "rotate-3" },
            { left: 100, color: "bg-chalk-yellow", rotate: "-rotate-[4deg]" },
            { left: 144, color: "bg-chalk-pink", rotate: "rotate-3" },
            { left: 188, color: "bg-sky", rotate: "-rotate-[4deg]" },
          ].map((chalk) => (
            <div key={chalk.left} aria-hidden className="pointer-events-none absolute bottom-[22px]" style={{ left: chalk.left }}>
              <div className={`h-3 w-[34px] rounded-md ${chalk.color} ${chalk.rotate}`} />
            </div>
          ))}
          <div aria-hidden className="pointer-events-none absolute right-16 bottom-[18px] h-[24px] w-[60px] overflow-hidden rounded-lg bg-wood-light">
            <div className="absolute top-3.5 left-0 h-2.5 w-full rounded bg-ink opacity-60" />
          </div>
        </div>
      </main>
    </SkyBackground>
  );
}
