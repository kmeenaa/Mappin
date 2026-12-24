"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Button } from "@/components/ui/Button";
import { BackPill } from "@/components/ui/BackPill";
import { FormCard } from "@/components/ui/FormCard";
import { SkyBackground } from "@/components/ui/SkyBackground";

const CODE_LENGTH = 6;

// A6-1. 아이 로그인 (docs/screens.md A6-1). 보호자에게 받은 연결 코드로 이 기기에 아이 프로필을 연결한다.
export default function ChildLoginPage() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSubmit() {
    if (code.length !== CODE_LENGTH || busy) return;
    setBusy(true);
    const child = await api.connectWithCode(code);
    if (!child) {
      setFailed(true);
      setBusy(false);
      return;
    }
    router.push(child.hasPin ? `/profiles/${child.id}/pin` : `/profiles/${child.id}/pin/new`);
  }

  return (
    <SkyBackground>
      <BackPill label={copy.childLogin.back} onClick={() => router.push("/")} />
      <main className="z-10 flex flex-1 flex-col items-center justify-center p-6">
        <FormCard className="max-w-[540px] items-center gap-3">
          <Image src="/images/student-face.svg" alt="" width={96} height={96} />
          <h1 className="mt-4 font-display text-[34px] leading-none text-ink">{copy.childLogin.title}</h1>
          <p className="text-[14px] text-ink-soft">{copy.childLogin.subtitle}</p>

          {/* 숫자 6칸: 보이지 않는 입력칸 하나가 키보드 입력과 붙여넣기를 받는다 */}
          <div className="relative mt-2" onClick={() => inputRef.current?.focus()}>
            <div className="flex gap-2.5" aria-hidden>
              {Array.from({ length: CODE_LENGTH }, (_, i) => (
                <span
                  key={i}
                  className={`flex h-16 w-14 items-center justify-center rounded-[14px] border-2 font-display text-[28px] text-ink ${
                    i < code.length ? "border-wood-dark bg-paper" : "border-wood-light bg-cream"
                  }`}
                >
                  {code[i] ?? ""}
                </span>
              ))}
            </div>
            <input
              ref={inputRef}
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-label={copy.childLogin.subtitle}
              value={code}
              maxLength={CODE_LENGTH}
              onChange={(e) => {
                setFailed(false);
                setCode(e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH));
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSubmit();
              }}
              className="absolute inset-0 h-full w-full cursor-text opacity-0"
            />
          </div>

          <p role="status" className={`text-[12px] ${failed ? "text-coral-dark" : "text-ink-soft"}`}>
            {failed ? copy.childLogin.failed : copy.childLogin.hint}
          </p>

          <div className="mt-2 flex w-full justify-end">
            <Button onClick={handleSubmit} disabled={code.length !== CODE_LENGTH || busy}>
              {copy.childLogin.submit}
            </Button>
          </div>
        </FormCard>
      </main>
    </SkyBackground>
  );
}
