"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Icon } from "@/components/ui/Icon";
import type { Child } from "@/lib/types";
import { isAllowedStudentName, isValidNickname } from "@/lib/rules/signupValidation";
import { STUDENT_ANIMAL_INFO } from "@/content/students";
import { useStudentStore } from "@/stores/studentStore";
import { StudentWave } from "@/components/world/StudentWave";
import { TeacherFace } from "@/components/world/TeacherFace";
import { TEACHER_MODEL_URL } from "@/lib/teachers";
import { Stage } from "@/components/ui/Stage";
import { StageBackdrop } from "@/components/ui/StageBackdrop";
import { BackPill } from "@/components/ui/BackPill";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { loadSoundSetting, useSoundStore } from "@/stores/soundStore";
import { playSfx } from "@/lib/sound/sfx";

// B8. 마이페이지 (docs/screens.md B8, Figma 33:1231). 프로토타입 범위: 닉네임 변경만.
// 친구 버튼은 친구 화면(B6)을 만드는 구현 순서 8에서 함께 붙인다.
export default function MyPage() {
  const router = useRouter();
  const [child, setChild] = useState<Child | null>(null);
  // 보호자 화면으로 가기 전 보호자 비밀번호를 확인한다
  const [parentGate, setParentGate] = useState(false);
  const [gatePassword, setGatePassword] = useState("");
  const [gateError, setGateError] = useState(false);
  const [nickname, setNickname] = useState("");
  const [studentName, setStudentName] = useState("");
  const [failed, setFailed] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const muted = useSoundStore((state) => state.muted);

  useEffect(() => {
    loadSoundSetting();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const childId = await api.getCurrentChildId();
      if (!childId) {
        router.replace("/profiles");
        return;
      }
      const children = await api.getChildren();
      if (cancelled) return;
      const found = children.find((c) => c.id === childId) ?? null;
      setChild(found);
      setNickname(found?.nickname ?? "");
      setStudentName(found?.student?.name ?? "");
      // 학생 동물은 B8에서 바꿀 수 없으므로 여기서 읽어 3D 학생에 쓴다.
      useStudentStore.getState().set(found?.student?.animal ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleSave() {
    setSubmitted(true);
    setSaved(false);
    setFailed(false);
    if (!child || !isValidNickname(nickname)) return;
    if (child.student && !isAllowedStudentName(studentName)) return;
    setSaving(true);
    try {
      let updated = await api.updateNickname(child.id, nickname.trim());
      if (child.student && studentName.trim() !== child.student.name) {
        updated = await api.updateStudentName(child.id, studentName.trim());
      }
      setChild(updated);
      setStudentName(updated.student?.name ?? "");
      setSaved(true);
    } catch {
      setFailed(true);
    }
    setSaving(false);
  }

  function closeGate() {
    setParentGate(false);
    setGatePassword("");
    setGateError(false);
  }

  async function handleParentGate() {
    const ok = await api.verifyGuardianPassword(gatePassword);
    if (!ok) {
      setGateError(true);
      return;
    }
    router.push("/parent");
  }

  if (!child) return null;

  const nicknameError = submitted && !isValidNickname(nickname) ? copy.childProfile.errors.nicknameRequired : undefined;

  const studentNameError =
    submitted && child.student && !isAllowedStudentName(studentName)
      ? studentName.trim().length === 0
        ? copy.mypage.studentNameEmpty
        : copy.mypage.studentNameRejected
      : undefined;

  return (
    <Stage>
      <StageBackdrop variant="flowers" />
      <BackPill label={copy.mypage.back} onClick={() => router.push("/home")} />
      <main className="absolute top-[40px] left-[262px] flex w-[500px] flex-col items-center gap-3 rounded-[28px] border-2 border-wood-light bg-paper p-7 shadow-[0px_14px_28px_0px_#4a332642]">
        <div className="rounded-full border-[3px] border-wood-light">
          <TeacherFace
            url={TEACHER_MODEL_URL[child.teacher]}
            size={120}
            framing="bust"
            fallback={<Image src="/images/student-face.svg" alt="" width={120} height={120} />}
          />
        </div>
        <h1 className="font-display text-[30px] text-ink">{copy.mypage.title(child.nickname)}</h1>
        <span className="rounded-full bg-cream px-2.5 py-[3px] text-xs text-ink-soft">{copy.mypage.gradeChip}</span>

        <div className="flex w-full flex-col gap-3">
          <Input
            label={copy.mypage.nicknameLabel}
            value={nickname}
            maxLength={8}
            hint={copy.mypage.nicknameHint}
            onChange={(e) => {
              setNickname(e.target.value);
              setSaved(false);
            }}
            error={nicknameError}
          />
          {child.student ? (
            <div className="flex w-full items-center gap-4 rounded-[18px] bg-cream p-3">
              <div
                className="relative h-[110px] w-[110px] shrink-0"
                aria-label={STUDENT_ANIMAL_INFO[child.student.animal].label}
              >
                <StudentWave size={{ width: 110, height: 110 }} fallback={null} />
              </div>
              <div className="flex-1">
                <Input
                  label={copy.mypage.studentNameLabel}
                  value={studentName}
                  maxLength={8}
                  hint={copy.mypage.studentNameHint}
                  onChange={(e) => {
                    setStudentName(e.target.value);
                    setSaved(false);
                  }}
                  error={studentNameError}
                />
              </div>
            </div>
          ) : null}
          {failed || saved ? (
            <div className="flex justify-end">
              {failed ? (
                <span role="alert" className="text-sm text-ink">
                  {copy.mypage.saveFailed}
                </span>
              ) : (
                <span role="status" className="text-sm text-leaf-dark">
                  {copy.mypage.saved}
                </span>
              )}
            </div>
          ) : null}
        </div>

        <div className="flex w-full items-center justify-between rounded-[18px] bg-cream px-4 py-3">
          <span id="sound-label" className="text-[15px] text-ink">
            {copy.mypage.soundLabel}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={!muted}
            aria-labelledby="sound-label"
            onClick={() => {
              useSoundStore.getState().setMuted(!muted);
              if (muted) playSfx("click"); // 켜질 때 한 번 들려 준다
            }}
            className={`relative h-8 w-14 shrink-0 rounded-full border-2 transition-colors ${
              muted ? "border-wood-light bg-paper" : "border-leaf-dark bg-leaf-dark"
            }`}
          >
            <span
              aria-hidden
              className={`absolute top-0.5 h-6 w-6 rounded-full shadow transition-all ${
                muted ? "left-0.5 bg-wood-light" : "left-[26px] bg-paper"
              }`}
            />
          </button>
        </div>

        <div className="flex w-full items-center justify-between gap-2.5">
          <div className="flex gap-2.5">
            <Button variant="secondary" onClick={() => router.push("/boards")}>
              <Icon name="notebook" className="mr-2" />
              {copy.mypage.pastBoards}
            </Button>
            <Button variant="secondary" onClick={() => router.push("/letters")}>
              <Icon name="mail" className="mr-2" />
              {copy.mypage.letters}
            </Button>
          </div>
          <Button disabled={saving} onClick={handleSave}>
            {copy.mypage.save}
          </Button>
        </div>
        <button
          type="button"
          onClick={() => setParentGate(true)}
          className="flex items-center gap-1.5 text-[14px] text-ink-soft hover:underline"
        >
          <Icon name="lock" />
          {copy.mypage.toParent}
        </button>
      </main>

      <Sheet title={copy.profiles.passwordCheckTitle} open={parentGate} onClose={closeGate}>
        <div className="flex flex-col gap-3">
          <Input
            label={copy.login.password}
            type="password"
            value={gatePassword}
            onChange={(e) => setGatePassword(e.target.value)}
            error={gateError ? copy.profiles.passwordCheckFailed : undefined}
          />
          <Button onClick={() => void handleParentGate()}>{copy.profiles.passwordCheckSubmit}</Button>
        </div>
      </Sheet>
    </Stage>
  );
}
