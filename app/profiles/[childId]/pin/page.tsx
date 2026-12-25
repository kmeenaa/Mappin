"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import type { Child } from "@/lib/types";
import { routeForChild } from "@/lib/rules/childRoutes";
import { PIN_LENGTH } from "@/lib/rules/pinRules";
import { PinPad } from "@/components/auth/PinPad";
import { BackPill } from "@/components/ui/BackPill";
import { FormCard } from "@/components/ui/FormCard";
import { SkyBackground } from "@/components/ui/SkyBackground";
import { TeacherFace } from "@/components/world/TeacherFace";
import { TEACHER_MODEL_URL } from "@/lib/teachers";

// A7-1. 비밀번호 입력 (docs/screens.md A7-1).
export default function PinEnterPage() {
  const router = useRouter();
  const { childId } = useParams<{ childId: string }>();
  const [child, setChild] = useState<Child | null>(null);
  const [pin, setPin] = useState("");
  const [wrong, setWrong] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const mine = await api.getMyChildren();
      if (cancelled) return;
      const found = mine.find((c) => c.id === childId);
      if (!found) {
        router.replace("/profiles");
        return;
      }
      if (!found.hasPin) {
        router.replace(`/profiles/${found.id}/pin/new`);
        return;
      }
      setChild(found);
    })();
    return () => {
      cancelled = true;
    };
  }, [childId, router]);

  async function handleChange(next: string) {
    if (!child || busy) return;
    setWrong(false);
    setPin(next);
    if (next.length < PIN_LENGTH) return;
    setBusy(true);
    const ok = await api.verifyChildPin(child.id, next);
    if (!ok) {
      setWrong(true);
      setShakeKey((k) => k + 1);
      setPin("");
      setBusy(false);
      return;
    }
    await api.selectChild(child.id);
    router.push(routeForChild(child));
  }

  if (!child) return null;

  return (
    <SkyBackground>
      <BackPill label={copy.pin.enter.back} onClick={() => router.push("/profiles")} />
      <main className="z-10 flex flex-1 flex-col items-center justify-center p-6">
        <FormCard className="max-w-[460px] items-center gap-5">
          <div className="flex items-center gap-4">
            <div className="shrink-0 rounded-full border-[3px] border-wood-light bg-cream p-0.5">
              <TeacherFace
                url={TEACHER_MODEL_URL[child.teacher]}
                size={64}
                framing="bust"
                fallback={<Image src="/images/student-face.svg" alt="" width={64} height={64} />}
              />
            </div>
            <h1 className="font-display text-[30px] leading-none text-ink">{copy.pin.enter.title(child.nickname)}</h1>
          </div>

          <div key={shakeKey}>
            <PinPad value={pin} onChange={handleChange} shake={wrong} disabled={busy} />
          </div>

          {/* 틀렸을 때와 "잊었어요"를 눌렀을 때는 안내 줄 자리에 문구를 바꿔 보여 카드 높이가 변하지 않는다 */}
          <p role="status" className="flex h-4 items-center gap-2 text-[12px] text-ink-soft">
            {wrong ? (
              <span className="text-[14px] text-coral-dark">{copy.pin.enter.wrong}</span>
            ) : forgot ? (
              <span>{copy.pin.enter.forgotNotice}</span>
            ) : (
              <>
                {copy.pin.enter.forgotLead}
                <span aria-hidden>→</span>
                <button type="button" onClick={() => setForgot(true)} className="text-[12px] text-leaf-dark hover:underline">
                  {copy.pin.enter.forgotAction}
                </button>
              </>
            )}
          </p>
        </FormCard>
      </main>
    </SkyBackground>
  );
}
