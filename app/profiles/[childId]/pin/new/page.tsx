"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import type { Child } from "@/lib/types";
import { routeForChild } from "@/lib/rules/childRoutes";
import { PIN_LENGTH, pinProblem } from "@/lib/rules/pinRules";
import { PinPad } from "@/components/auth/PinPad";
import { BackPill } from "@/components/ui/BackPill";
import { FormCard } from "@/components/ui/FormCard";
import { SkyBackground } from "@/components/ui/SkyBackground";

// A7-2. 비밀번호 정하기 (docs/screens.md A7-2). A5 직후(?from=signup)나 보호자 화면(?from=parent)에서 왔으면 A7로, 프로필 선택에서 왔으면 A8 또는 B0로 간다.
function PinCreate() {
  const router = useRouter();
  const search = useSearchParams();
  const { childId } = useParams<{ childId: string }>();
  const backToProfiles = search.get("from") !== null;
  const [child, setChild] = useState<Child | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [first, setFirst] = useState("");
  const [pin, setPin] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [busy, setBusy] = useState(false);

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
      setChild(found);
    })();
    return () => {
      cancelled = true;
    };
  }, [childId, router]);

  function fail(text: string) {
    setMessage(text);
    setShakeKey((k) => k + 1);
    setPin("");
  }

  async function handleChange(next: string) {
    if (!child || busy) return;
    setMessage(null);
    setPin(next);
    if (next.length < PIN_LENGTH) return;

    if (step === 1) {
      const problem = pinProblem(next);
      if (problem === "same") return fail(copy.pin.create.same);
      if (problem === "sequence") return fail(copy.pin.create.sequence);
      setFirst(next);
      setPin("");
      setStep(2);
      return;
    }

    if (next !== first) {
      setFirst("");
      setStep(1);
      return fail(copy.pin.create.mismatch);
    }
    setBusy(true);
    const saved = await api.setChildPin(child.id, next);
    if (backToProfiles) {
      router.push("/profiles");
      return;
    }
    await api.selectChild(saved.id);
    router.push(routeForChild(saved));
  }

  function handleBack() {
    if (step === 2) {
      setStep(1);
      setFirst("");
      setPin("");
      setMessage(null);
      return;
    }
    router.push("/profiles");
  }

  if (!child) return null;

  return (
    <SkyBackground>
      <BackPill label={copy.pin.create.back} onClick={handleBack} />
      <main className="z-10 flex flex-1 flex-col items-center justify-center p-6">
        <FormCard className="max-w-[460px] items-center gap-4">
          <span className="rounded-full bg-sun px-3 py-0.5 text-[12px] text-ink">{copy.pin.create.step(step)}</span>
          <h1 className="font-display text-[32px] leading-none text-ink">{copy.pin.create.title}</h1>
          <p role="status" className={`text-[13px] ${message ? "text-coral-dark" : "text-ink-soft"}`}>
            {message ?? copy.pin.create.subtitle}
          </p>

          <div key={shakeKey} className="mt-2">
            <PinPad value={pin} onChange={handleChange} shake={message !== null} disabled={busy} />
          </div>
        </FormCard>
      </main>
    </SkyBackground>
  );
}

export default function PinCreatePage() {
  return (
    <Suspense fallback={null}>
      <PinCreate />
    </Suspense>
  );
}
