"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { isValidNickname } from "@/lib/rules/signupValidation";
import type { TeacherLook } from "@/lib/types";
import { TeacherFace } from "@/components/world/TeacherFace";
import { TEACHER_LOOKS, TEACHER_MODEL_URL, TEACHER_SLOT_COUNT } from "@/lib/teachers";
import { TeacherPreview } from "@/components/world/TeacherPreview";
import { useSignupStore } from "@/stores/signupStore";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { SkyBackground } from "@/components/ui/SkyBackground";
import { FormCard } from "@/components/ui/FormCard";
import { StepIndicator } from "@/components/ui/StepIndicator";
import { BackPill } from "@/components/ui/BackPill";

// A5. 아이 프로필 만들기 (docs/screens.md A5). 이름, 생년월일, 학교는 묻지 않는다.
export default function ChildProfilePage() {
  const router = useRouter();
  const consents = useSignupStore((state) => state.draft.consents);
  const resetSignup = useSignupStore((state) => state.reset);
  const [nickname, setNickname] = useState("");
  const [teacher, setTeacher] = useState<TeacherLook | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [creating, setCreating] = useState(false);

  const nicknameError = submitted && !isValidNickname(nickname) ? copy.childProfile.errors.nicknameRequired : undefined;

  async function handleNext() {
    setSubmitted(true);
    if (!isValidNickname(nickname) || teacher === null) return;
    setCreating(true);
    const child = await api.createChild({
      nickname: nickname.trim(),
      teacher,
      voiceAllowed: consents.voice,
      friendsAllowed: consents.friendsVisibility,
    });
    resetSignup();
    router.push(`/profiles/${child.id}/pin/new?from=signup`);
  }

  return (
    <SkyBackground variant="flowers">
      <BackPill label={copy.nav.backPrev} onClick={() => router.back()} />

      <main className="z-10 flex flex-1 flex-wrap content-center items-stretch justify-center gap-4 px-4 py-8">
        <FormCard className="max-w-[540px] gap-4">
          <StepIndicator steps={copy.signup.stepNumbers} current={3} />
          <div className="flex items-center gap-4">
            {/* 동그란 프로필 프레임. 선생님을 고르면 그 얼굴이, 고르기 전에는 기본 얼굴이 보임 */}
            <div className="shrink-0 rounded-full border-[3px] border-wood-light bg-cream p-0.5">
              {teacher ? (
                <TeacherFace
                  url={TEACHER_MODEL_URL[teacher]}
                  size={72}
                  fallback={<Image src="/images/student-face.svg" alt="" width={72} height={72} />}
                />
              ) : (
                <Image src="/images/student-face.svg" alt="" width={72} height={72} className="rounded-full" />
              )}
            </div>
            <h1 className="font-display text-[28px] leading-none text-ink">{copy.childProfile.title}</h1>
          </div>

          <Input
            label={copy.childProfile.nickname}
            placeholder={copy.childProfile.nicknamePlaceholder}
            value={nickname}
            maxLength={8}
            onChange={(e) => setNickname(e.target.value)}
            error={nicknameError}
            hint={copy.childProfile.nicknameHint}
          />

          <p className="text-[15px] text-ink">{copy.childProfile.grade}</p>
          <div className="flex gap-2">
            {[3, 4, 5, 6].map((g) => (
              <span
                key={g}
                aria-current={g === 5 ? "true" : undefined}
                className={`rounded-full px-[18px] py-2 text-[15px] ${
                  g === 5 ? "bg-leaf-dark text-paper" : "bg-cream text-ink-soft opacity-50"
                }`}
              >
                {copy.childProfile.gradeLabel(g)}
              </span>
            ))}
          </div>
          <p className="text-[13px] text-ink-soft">{copy.childProfile.gradeOnly}</p>

          {submitted && teacher === null ? (
            <p role="alert" className="text-[13px] text-coral-dark">
              {copy.childProfile.errors.teacherRequired}
            </p>
          ) : null}

          <div className="flex justify-end">
            <Button disabled={creating} onClick={handleNext}>
              {copy.childProfile.next}
            </Button>
          </div>
        </FormCard>

        {/* 선생님 고르기: 오른쪽 상자에 선택지 4칸. 모델이 없는 칸은 비워 둔다 */}
        <FormCard className="max-w-[344px] gap-4 !p-6">
          <p className="font-display text-[20px] leading-none text-ink">{copy.childProfile.teacherLabel}</p>
          <div role="radiogroup" aria-label={copy.childProfile.teacherLabel} className="grid flex-1 grid-cols-2 grid-rows-2 gap-3">
            {Array.from({ length: TEACHER_SLOT_COUNT }, (_, i) => {
              const look = TEACHER_LOOKS[i];
              if (!look) {
                return (
                  <div
                    key={i}
                    className="flex h-full min-h-[168px] items-center justify-center rounded-[20px] border-2 border-dashed border-wood-light bg-cream/60 text-[13px] text-ink-soft"
                  >
                    {copy.childProfile.teacherSoon}
                  </div>
                );
              }
              const selected = teacher === look;
              return (
                <button
                  key={look}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={copy.childProfile.teacherOption(i + 1)}
                  onClick={() => setTeacher(look)}
                  className={`flex h-full min-h-[168px] items-center justify-center rounded-[20px] border-2 bg-cream transition ${
                    selected ? "border-leaf-dark ring-2 ring-leaf-dark" : "border-wood-light hover:brightness-95"
                  }`}
                >
                  <TeacherPreview
                    url={TEACHER_MODEL_URL[look]}
                    size={{ width: 120, height: 150 }}
                    fallback={<span className="text-[13px] text-ink-soft">{copy.childProfile.teacherOption(i + 1)}</span>}
                  />
                </button>
              );
            })}
          </div>
        </FormCard>
      </main>
    </SkyBackground>
  );
}
