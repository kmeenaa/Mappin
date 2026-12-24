"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Button } from "@/components/ui/Button";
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
        {/* 시작 카드 — Figma: 520w, paper bg, rounded-[32px], border-2 wood-light, shadow */}
        <div className="flex w-full max-w-[520px] flex-col items-center gap-4 rounded-[32px] border-2 border-wood-light bg-paper p-9 shadow-[0px_16px_32px_0px_#4a332647]">
          {/* 그림: 학생 얼굴 + 작은 칠판 */}
          <div className="relative h-[150px] w-[300px]">
            <div className="absolute left-[120px] top-[10px] h-[110px] w-[170px] rounded-[18px] bg-wood">
              <div className="absolute left-2 top-2 h-[86px] w-[154px] rounded-[12px] bg-board" />
              <div className="absolute left-6 top-[22px] h-[18px] w-10 rounded-[5px] bg-paper" />
              <div className="absolute left-[90px] top-[22px] h-[18px] w-11 rounded-[5px] bg-paper" />
              <div className="absolute left-10 top-[60px] h-[18px] w-[50px] rounded-[5px] bg-paper" />
            </div>
            <div className="absolute left-[10px] top-[30px] h-[120px] w-[120px]">
              <Image src="/images/student-face.svg" alt="" fill />
            </div>
          </div>

          {/* 타이틀 */}
          <h1 className="font-display text-[56px] leading-none text-leaf-dark">
            {copy.start.serviceName}
          </h1>

          {/* 태그라인 */}
          <p className="text-[18px] text-ink-soft">
            {copy.start.tagline}
          </p>

          {/* 버튼 영역 */}
          <div className="flex flex-col items-center gap-2.5">
            <Button onClick={() => router.push("/opening")}>
              {copy.start.newHere}
            </Button>

            {/* "보호자와 함께 해요" 칩 */}
            <span className="rounded-full bg-cream px-3 py-0.5 text-[13px] text-ink">
              {copy.start.newHereHint}
            </span>

            {/* 로그인 버튼 둘 */}
            <div className="flex gap-2.5">
              <Button variant="secondary" onClick={() => router.push("/login")}>
                {copy.start.guardianLogin}
              </Button>
              <Button variant="secondary" onClick={() => router.push("/child-login")}>
                {copy.start.childLogin}
              </Button>
            </div>
          </div>
        </div>
      </main>
    </SkyBackground>
  );
}
