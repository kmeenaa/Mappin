"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Icon } from "@/components/ui/Icon";
import type { Child } from "@/lib/types";
import { Sheet } from "@/components/ui/Sheet";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { SkyBackground } from "@/components/ui/SkyBackground";
import { TeacherFace } from "@/components/world/TeacherFace";
import { TEACHER_MODEL_URL } from "@/lib/teachers";

type PendingAction = "addChild" | "parentScreen" | null;

// A7. 프로필 선택 (docs/screens.md A7).
export default function ProfilesPage() {
  const router = useRouter();
  const [children, setChildren] = useState<Child[] | null>(null);
  const [pending, setPending] = useState<PendingAction>(null);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loggedIn = await api.isLoggedIn();
      if (!loggedIn) {
        router.replace("/");
        return;
      }
      const mine = await api.getMyChildren();
      if (!cancelled) setChildren(mine);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  // 아이 비밀번호를 넣어야 들어가고(A7-1), 아직 정하지 않은 아이는 먼저 정한다(A7-2).
  function handlePick(child: Child) {
    router.push(child.hasPin ? `/profiles/${child.id}/pin` : `/profiles/${child.id}/pin/new`);
  }

  async function handleConfirmPassword() {
    const ok = await api.verifyGuardianPassword(password);
    if (!ok) {
      setPasswordError(true);
      return;
    }
    const action = pending;
    setPending(null);
    setPassword("");
    setPasswordError(false);
    if (action === "addChild") router.push("/signup/child");
    if (action === "parentScreen") router.push("/parent");
  }

  if (!children) return null;

  return (
    <SkyBackground>
      <main className="z-10 flex flex-1 flex-col items-center justify-center gap-12 px-6 py-10">
        <h1 className="rounded-full border-2 border-wood-light bg-paper px-7 py-3 font-display text-[30px] leading-none text-ink shadow-[0px_4px_10px_0px_#4a332626]">
          {copy.profiles.title}
        </h1>

        <ul className="flex flex-wrap items-start justify-center gap-7">
          {children.map((child) => (
            <li key={child.id}>
              <button
                type="button"
                onClick={() => handlePick(child)}
                className="flex w-[220px] flex-col items-center gap-2.5 rounded-[32px] border-2 border-wood-light bg-paper p-7 shadow-[0px_12px_26px_0px_#4a332642] transition hover:-translate-y-0.5"
              >
                <div className="shrink-0 rounded-full border-[3px] border-wood-light bg-cream p-0.5">
                  <TeacherFace
                    url={TEACHER_MODEL_URL[child.teacher]}
                    size={114}
                    framing="bust"
                    fallback={<Image src="/images/student-face.svg" alt="" width={114} height={114} />}
                  />
                </div>
                <span className="font-display text-[28px] leading-none text-ink">
                  {child.nickname}
                </span>
                <span className="rounded-full bg-cream px-3 py-1 text-[12px] text-ink-soft">
                  {child.practiceDoneAt
                    ? copy.profiles.gradeChip(child.grade)
                    : copy.profiles.firstTimeChip(child.grade)}
                </span>
              </button>
            </li>
          ))}

          <li>
            <button
              type="button"
              onClick={() => setPending("addChild")}
              className="flex h-[252px] w-[220px] flex-col items-center justify-center gap-2.5 rounded-[32px] border-2 border-dashed border-wood-light bg-cream p-7 transition hover:-translate-y-0.5"
            >
              <span
                className="font-display text-[56px] leading-none text-wood-dark"
                aria-hidden
              >
                +
              </span>
              <span className="font-display text-[18px] text-wood-dark">
                {copy.profiles.addChild}
              </span>
              <span className="text-[12px] text-ink-soft">
                <Icon name="lock" className="mr-1" />
                {copy.profiles.guardianCheck}
              </span>
            </button>
          </li>
        </ul>

        {/* Figma A7: 카드 아래에서 130px 떨어져 있다 (gap 48 + 82) */}
        <div className="mt-[82px]">
          <Button
            variant="secondary"
            onClick={() => setPending("parentScreen")}
          >
            <Icon name="lock" className="mr-2" />
            {copy.profiles.parentScreenLocked}
          </Button>
        </div>

        <Sheet
          title={copy.profiles.passwordCheckTitle}
          open={pending !== null}
          onClose={() => {
            setPending(null);
            setPassword("");
            setPasswordError(false);
          }}
        >
          <div className="flex flex-col gap-3">
            <Input
              label={copy.login.password}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={
                passwordError ? copy.profiles.passwordCheckFailed : undefined
              }
            />
            <Button onClick={handleConfirmPassword}>
              {copy.profiles.passwordCheckSubmit}
            </Button>
          </div>
        </Sheet>
      </main>
    </SkyBackground>
  );
}
