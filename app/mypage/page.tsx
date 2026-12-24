"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Icon } from "@/components/ui/Icon";
import type { Child } from "@/lib/types";
import { isValidNickname } from "@/lib/rules/signupValidation";
import { Stage } from "@/components/ui/Stage";
import { StageBackdrop } from "@/components/ui/StageBackdrop";
import { BackPill } from "@/components/ui/BackPill";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

// B8. 마이페이지 (docs/screens.md B8, Figma 33:1231). 프로토타입 범위: 닉네임 변경만.
// 친구 버튼은 친구 화면(B6)을 만드는 구현 순서 8에서 함께 붙인다.
export default function MyPage() {
  const router = useRouter();
  const [child, setChild] = useState<Child | null>(null);
  const [nickname, setNickname] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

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
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleSave() {
    setSubmitted(true);
    setSaved(false);
    if (!child || !isValidNickname(nickname)) return;
    setSaving(true);
    const updated = await api.updateNickname(child.id, nickname.trim());
    setChild(updated);
    setSaving(false);
    setSaved(true);
  }

  if (!child) return null;

  const nicknameError = submitted && !isValidNickname(nickname) ? copy.childProfile.errors.nicknameRequired : undefined;

  return (
    <Stage>
      <StageBackdrop />
      <BackPill label={copy.mypage.back} onClick={() => router.push("/home")} />
      <main className="absolute top-[113px] left-[262px] flex w-[500px] flex-col items-center gap-4 rounded-[28px] border-2 border-wood-light bg-paper p-7 shadow-[0px_14px_28px_0px_#4a332642]">
        <Image src="/images/student-face.svg" alt="" width={120} height={120} />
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
          <div className="flex items-center justify-end gap-3">
            {saved ? (
              <span role="status" className="text-sm text-leaf-dark">
                {copy.mypage.saved}
              </span>
            ) : null}
            <Button disabled={saving} onClick={handleSave}>
              {copy.mypage.save}
            </Button>
          </div>
        </div>

        <div className="h-0.5 w-full bg-wood-light" />
        <div className="flex gap-2.5">
          <Button variant="secondary" onClick={() => router.push("/boards")}>
            <Icon name="notebook" className="mr-2" />
            {copy.mypage.pastBoards}
          </Button>
        </div>
      </main>
    </Stage>
  );
}
