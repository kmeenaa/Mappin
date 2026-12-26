"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { devToolsEnabled } from "@/lib/devTools";
import { isValidPhone } from "@/lib/rules/signupValidation";
import { useSignupStore } from "@/stores/signupStore";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { SkyBackground } from "@/components/ui/SkyBackground";
import { FormCard } from "@/components/ui/FormCard";
import { StepIndicator } from "@/components/ui/StepIndicator";
import { BackPill } from "@/components/ui/BackPill";

const CODE_SECONDS = 3 * 60;

// A4. 보호자 확인 (docs/screens.md A4). 000000이면 항상 성공한다 (가짜 데이터).
export default function VerifyPage() {
  const router = useRouter();
  const draft = useSignupStore((state) => state.draft);
  const setPhone = useSignupStore((state) => state.setPhone);

  const [phone, setPhoneInput] = useState(draft.phone);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!sent || secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [sent, secondsLeft]);

  async function handleSendCode() {
    if (!isValidPhone(phone)) return;
    setPhone(phone);
    await api.requestPhoneCode(phone);
    setSent(true);
    setCode("");
    setSecondsLeft(CODE_SECONDS);
    setMessage(null);
  }

  async function handleSkipForTesting() {
    const testPhone = isValidPhone(phone) ? phone : "01000000000";
    setPhone(testPhone);
    await api.requestPhoneCode(testPhone);
    await api.verifyPhoneCode("000000");
    await api.completeSignup({
      name: draft.name,
      email: draft.email,
      password: draft.password,
      consents: draft.consents,
    });
    router.push("/signup/child");
  }

  async function handleSubmitCode() {
    setSubmitting(true);
    const result = await api.verifyPhoneCode(code);
    setSubmitting(false);

    if (result.success) {
      await api.completeSignup({
        name: draft.name,
        email: draft.email,
        password: draft.password,
        consents: draft.consents,
      });
      router.push("/signup/child");
      return;
    }

    if (result.expired && result.attemptsLeft === 0) {
      setSent(false);
      setMessage(copy.verify.tooManyFails);
      return;
    }
    if (result.expired) {
      setMessage(copy.verify.expired);
      return;
    }
    setMessage(copy.verify.wrongCode(result.attemptsLeft));
  }

  return (
    <SkyBackground variant="flowers">
      <BackPill label={copy.nav.backPrev} onClick={() => router.push("/signup/consent")} />

      <main className="z-10 flex flex-1 flex-col items-center justify-center px-4 py-8">
        <FormCard className="max-w-[540px] gap-4">
          <StepIndicator steps={copy.signup.stepNumbers} current={2} />
          <h1 className="font-display text-[28px] leading-none text-ink">{copy.verify.title}</h1>

          <div className="flex items-end gap-2.5">
            <div className="flex-1">
              <Input
                label={copy.verify.phone}
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="010-0000-0000"
              />
            </div>
            <Button variant="secondary" disabled={!isValidPhone(phone)} onClick={handleSendCode}>
              {copy.verify.sendCode}
            </Button>
          </div>

          <p className="text-[15px] text-ink">{copy.verify.codeLabel}</p>
          <div className="relative flex gap-2.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className={`flex h-16 w-14 items-center justify-center rounded-[14px] border-2 font-display text-[28px] text-ink ${
                  code[i] ? "border-wood-dark bg-paper" : "border-wood-light bg-cream"
                }`}
              >
                {code[i] ?? ""}
              </div>
            ))}
            <input
              aria-label={copy.verify.codeLabel}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              disabled={!sent}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="absolute inset-0 w-full cursor-text opacity-0 disabled:cursor-not-allowed"
            />
          </div>

          {sent ? (
            <div className="flex gap-4 text-[14px]">
              <span className="text-wood-dark">{copy.verify.timeLeft(Math.max(0, secondsLeft))}</span>
              <button type="button" onClick={handleSendCode} className="text-leaf-dark">
                {copy.verify.resend}
              </button>
            </div>
          ) : null}

          {message ? <p className="text-[13px] text-coral-dark">{message}</p> : null}

          <div className="flex justify-end">
            <Button disabled={!sent || submitting || code.length !== 6} onClick={handleSubmitCode}>
              {copy.verify.submit}
            </Button>
          </div>

          {devToolsEnabled() ? (
            <button type="button" onClick={handleSkipForTesting} className="self-start text-[12px] text-ink-soft underline">
              {copy.verify.devSkip}
            </button>
          ) : null}
        </FormCard>
      </main>
    </SkyBackground>
  );
}
