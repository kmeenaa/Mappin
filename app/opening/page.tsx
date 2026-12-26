"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { copy } from "@/content/copy";
import { openingScenes } from "@/content/guide";
import { Button } from "@/components/ui/Button";
import { Stage } from "@/components/ui/Stage";
import { OpeningBackdrop } from "@/components/opening/OpeningBackdrop";
import { NextButton, OpeningDialogue, SkipButton } from "@/components/opening/OpeningChrome";
import { EmptyGarden, LetterClosed, LetterOpen, PromiseScene, QuietVillage, SCENE_SKY, ShadowAtDoor, SugarThief } from "@/components/opening/OpeningScenes";

type SceneNo = 1 | 2 | 3 | 4 | 5 | 6;
type Beat = { scene: SceneNo; line: number; open?: boolean };

// 장면 1은 편지(닫힘 → 펼침), 2~6은 장면마다 말을 하나씩 넘긴다. Figma 8. 오프닝.
const BEATS: Beat[] = [
  { scene: 1, line: 0 },
  { scene: 1, line: 0, open: true },
  { scene: 2, line: 0 },
  { scene: 3, line: 0 },
  { scene: 3, line: 1 },
  { scene: 4, line: 0 },
  { scene: 4, line: 1 },
  { scene: 5, line: 0 },
  { scene: 6, line: 0 },
  { scene: 6, line: 1 },
];
const LAST = BEATS.length - 1;

// A0. 오프닝 /opening: 가입 전에 마을 이야기를 보여주고 "선생님 되기"로 가입(A2)으로 이끈다.
export default function OpeningPage() {
  const router = useRouter();
  const [beat, setBeat] = useState(0);

  const current = BEATS[beat];
  const sky = SCENE_SKY[current.scene];
  const goSignup = () => router.push("/signup");
  const next = () => setBeat((b) => Math.min(b + 1, LAST));
  const dialogue = current.scene === 1 ? null : openingScenes[current.scene][current.line];
  const tag = dialogue?.speaker === "guide" ? copy.opening.guideTag : dialogue?.speaker === "student" ? copy.opening.studentTag : undefined;

  return (
    <Stage className={sky.className}>
      <OpeningBackdrop count={sky.stars} seed={current.scene * 97} />
      <div key={`${current.scene}-${current.open ? "open" : "closed"}`} className="opening-fade absolute inset-0">
        {current.scene === 1 ? (current.open ? <LetterOpen /> : <LetterClosed onOpen={next} />) : null}
        {current.scene === 2 ? <QuietVillage /> : null}
        {current.scene === 3 ? <EmptyGarden /> : null}
        {current.scene === 4 ? <ShadowAtDoor /> : null}
        {current.scene === 5 ? <SugarThief /> : null}
        {current.scene === 6 ? <PromiseScene /> : null}
      </div>

      <SkipButton onSkip={goSignup} />
      {dialogue ? <OpeningDialogue tag={tag} line={dialogue.text} lineKey={`${current.scene}-${current.line}`} /> : null}

      {current.scene === 1 && !current.open ? null : beat === LAST ? (
        <div className="absolute right-8 bottom-[27px] z-30 flex flex-col items-end gap-2.5">
          <Button onClick={goSignup}>{copy.opening.becomeTeacher}</Button>
          <p className="text-[15px] text-chalk">{copy.opening.withGuardian}</p>
        </div>
      ) : (
        <NextButton onNext={next} />
      )}
    </Stage>
  );
}
