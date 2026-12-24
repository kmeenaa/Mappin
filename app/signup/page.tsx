"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { isValidEmail, isValidGuardianName, isValidPassword } from "@/lib/rules/signupValidation";
import { useSignupStore } from "@/stores/signupStore";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { SkyBackground } from "@/components/ui/SkyBackground";
import { FormCard } from "@/components/ui/FormCard";
import { StepIndicator } from "@/components/ui/StepIndicator";
import { BackPill } from "@/components/ui/BackPill";

// A2. 보호자 가입 (docs/screens.md A2).
export default function SignupPage() {
  const router = useRouter();
  const draft = useSignupStore((state) => state.draft);
  const setAccount = useSignupStore((state) => state.setAccount);

  const [name, setName] = useState(draft.name);
  const [email, setEmail] = useState(draft.email);
  const [password, setPassword] = useState(draft.password);
  const [showPassword, setShowPassword] = useState(false);
  const [guardianChecked, setGuardianChecked] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [emailTaken, setEmailTaken] = useState(false);
  const [checking, setChecking] = useState(false);

  const nameError = submitted && !isValidGuardianName(name) ? copy.signup.errors.nameRequired : undefined;
  const emailError = submitted && !isValidEmail(email) ? copy.signup.errors.emailInvalid : emailTaken ? copy.signup.errors.emailTaken : undefined;
  const passwordError = submitted && !isValidPassword(password) ? copy.signup.errors.passwordTooShort : undefined;
  const guardianCheckError = submitted && !guardianChecked ? copy.signup.errors.guardianCheckRequired : undefined;

  async function handleNext() {
    setSubmitted(true);
    setEmailTaken(false);
    if (!isValidGuardianName(name) || !isValidEmail(email) || !isValidPassword(password) || !guardianChecked) {
      return;
    }
    setChecking(true);
    const available = await api.checkEmailAvailable(email.trim());
    setChecking(false);
    if (!available) {
      setEmailTaken(true);
      return;
    }
    setAccount({ name: name.trim(), email: email.trim(), password });
    router.push("/signup/consent");
  }

  return (
    <SkyBackground variant="flowers">
      <BackPill label={copy.nav.backToStart} onClick={() => router.push("/")} />

      <main className="z-10 flex flex-1 flex-col items-center justify-center px-4 py-8">
        <FormCard className="max-w-[540px] gap-4">
          <StepIndicator steps={copy.signup.stepNumbers} current={0} />
          <h1 className="font-display text-[28px] leading-none text-ink">{copy.signup.title}</h1>

          <Input
            label={copy.signup.name}
            placeholder={copy.signup.namePlaceholder}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={nameError}
          />
          <div className="flex flex-col gap-2">
            <Input
              label={copy.signup.email}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={emailError}
            />
            {emailTaken ? (
              <Link href="/login" className="text-[14px] text-leaf-dark">
                {copy.signup.emailTakenLogin}
              </Link>
            ) : null}
          </div>
          <Input
            label={copy.signup.password}
            type={showPassword ? "text" : "password"}
            placeholder={copy.signup.passwordHint}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={passwordError}
            hint={copy.signup.passwordShowHint}
            hintIcon="eye"
            autoComplete="new-password"
            trailing={
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="rounded-full bg-cream px-3 py-1 text-[14px] text-ink"
              >
                {copy.signup.showPassword}
              </button>
            }
          />

          <div className="flex flex-col gap-2">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl bg-cream p-3.5 text-[14px] text-ink">
              <input
                type="checkbox"
                className="peer sr-only"
                checked={guardianChecked}
                onChange={(e) => setGuardianChecked(e.target.checked)}
              />
              <span
                aria-hidden
                className="flex size-6 shrink-0 items-center justify-center rounded-[7px] border-2 border-wood-light bg-paper text-[16px] text-transparent peer-checked:border-leaf-dark peer-checked:bg-leaf-dark peer-checked:text-paper peer-focus-visible:outline-2 peer-focus-visible:outline-leaf-dark"
              >
                ✓
              </span>
              {copy.signup.guardianCheck} {copy.signup.requiredSuffix}
            </label>
            {guardianCheckError ? <p className="text-[13px] text-coral-dark">{guardianCheckError}</p> : null}
          </div>

          <div className="flex justify-end">
            <Button disabled={checking} onClick={handleNext}>
              {copy.signup.next}
            </Button>
          </div>
        </FormCard>
      </main>
    </SkyBackground>
  );
}
