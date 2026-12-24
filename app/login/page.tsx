"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { SkyBackground } from "@/components/ui/SkyBackground";
import { FormCard } from "@/components/ui/FormCard";
import { BackPill } from "@/components/ui/BackPill";

// A6. 로그인 (docs/screens.md A6). 실패해도 이메일/비밀번호 중 무엇이 틀렸는지 알려주지 않는다.
export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [failed, setFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [forgotNotice, setForgotNotice] = useState(false);

  async function handleLogin() {
    setSubmitting(true);
    setFailed(false);
    try {
      await api.login(email.trim(), password);
      router.push("/profiles");
    } catch {
      setFailed(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SkyBackground>
      <BackPill label={copy.nav.backToStart} onClick={() => router.push("/")} />

      <main className="z-10 flex flex-1 flex-col items-center justify-center px-4 py-8">
        <FormCard className="max-w-[480px]">
          <h1 className="font-display text-[32px] leading-none text-ink">{copy.login.title}</h1>
          <p className="text-[15px] text-ink-soft">{copy.login.subtitle}</p>

          <Input label={copy.login.email} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input
            label={copy.login.password}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            hint={copy.login.passwordHint}
            hintIcon="eye"
          />

          {failed ? <p className="text-[13px] text-coral-dark">{copy.login.failed}</p> : null}

          <Button fullWidth disabled={submitting} onClick={handleLogin}>
            {copy.login.submit}
          </Button>

          <div className="flex justify-between text-[14px]">
            <button type="button" onClick={() => setForgotNotice(true)} className="text-ink-soft">
              {copy.login.forgotPassword}
            </button>
            <Link href="/signup" className="text-leaf-dark">
              {copy.login.signupLink} →
            </Link>
          </div>
          {forgotNotice ? <p className="text-[14px] text-ink-soft">{copy.login.forgotPasswordNotice}</p> : null}
        </FormCard>
      </main>
    </SkyBackground>
  );
}
