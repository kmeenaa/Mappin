"use client";

import Image from "next/image";
import { createPortal } from "react-dom";
import { copy } from "@/content/copy";
import { openingLetter } from "@/content/guide";
import { Art } from "@/components/opening/OpeningArt";
import { useBackdropSlot } from "@/components/ui/Stage";
import { TutorialOwl } from "@/components/world/TutorialOwl";

// 교장선생님 3D 모델. 모델이 안 뜨면 Figma의 2D 그림을 대신 보여 준다(수업을 막지 않는다).
function Owl({ size }: { size: number }) {
  return <TutorialOwl size={size} fallback={<Art src="owl" x={0} y={0} w={size} h={size} />} />;
}

// 장면별 바탕색. 그림이 뜨기 전과 화면 가장자리 아래에 깔린다(그림 가장자리 색).
export const SCENE_SKY: Record<1 | 2 | 3 | 4 | 5 | 6, { className: string; stars: number }> = {
  1: { className: "bg-[#28326a]", stars: 0 },
  2: { className: "bg-[#3a5a3a]", stars: 0 },
  3: { className: "bg-[#3a5f3a]", stars: 0 },
  4: { className: "bg-[#44466f]", stars: 0 },
  5: { className: "bg-[#3b2f4e]", stars: 0 },
  6: { className: "bg-[#3a5f3a]", stars: 0 },
};

// 그림 가장자리를 부드럽게 흐려 뒤에 깔린 같은 그림과 이어 붙인다(경계선이 보이지 않게).
const FADE = "linear-gradient(to %s, transparent, black 3.5%, black 96.5%, transparent)";
const EDGE_FADE = {
  maskImage: `${FADE.replace("%s", "right")}, ${FADE.replace("%s", "bottom")}`,
  maskComposite: "intersect",
  WebkitMaskImage: `${FADE.replace("%s", "right")}, ${FADE.replace("%s", "bottom")}`,
  WebkitMaskComposite: "source-in",
} as const;

// 장면 그림 한 장. 1024 × 768 도화지를 가득 채우고, 도화지보다 넓은 화면은 같은 그림을 흐리게 키워 빈틈없이 채운다.
function SceneImage({ src }: { src: string }) {
  const slot = useBackdropSlot();
  const url = `/images/opening/${src}.jpg`;
  return (
    <>
      {slot ? createPortal(<div aria-hidden className="absolute inset-0 bg-cover bg-center blur-md" style={{ backgroundImage: `url(${url})` }} />, slot) : null}
      <Image src={url} alt="" aria-hidden width={1024} height={768} unoptimized priority className="pointer-events-none absolute inset-0 h-[768px] w-[1024px] max-w-none" style={EDGE_FADE} />
    </>
  );
}

// A0-1 편지(닫힘): 등불이 켜지고 편지가 떨어져 있다. 편지를 누르면 열린다.
export function LetterClosed({ onOpen }: { onOpen: () => void }) {
  return (
    <>
      <SceneImage src="scene1-letter-closed" />
      <button
        type="button"
        onClick={onOpen}
        aria-label={copy.opening.letterOpenLabel}
        className="absolute rounded-[20px] transition-transform hover:scale-105 focus-visible:outline-4 focus-visible:outline-sun"
        style={{ left: 374, top: 318, width: 262, height: 200 }}
      />
      <p className="opening-fade absolute top-[560px] left-1/2 -translate-x-1/2 rounded-full border-[1.5px] border-chalk bg-white/12 px-5 py-2.5 text-[18px] whitespace-nowrap text-chalk">
        {copy.opening.letterHint}
      </p>
    </>
  );
}

// 편지지의 줄 12개가 그림에서 놓인 높이(도화지 좌표). 글은 이 줄 위에 앉는다.
const LINE_TOP = 158;
const LINE_GAP = 37.2;
const rowTop = (n: number) => LINE_TOP + LINE_GAP * (n - 1) - LINE_GAP;

// A0-1 편지(펼침): 그림의 편지지 줄에 맞춰 글을 얹는다.
export function LetterOpen() {
  return (
    <>
      <SceneImage src="scene1-letter-open" />
      <div className="opening-letter absolute inset-0">
        <div className="absolute left-[303px] w-[428px] font-display text-[28px] leading-none text-wood-dark" style={{ top: rowTop(1), height: LINE_GAP, lineHeight: `${LINE_GAP - 4}px` }}>
          {openingLetter.to}
        </div>
        {openingLetter.body.map((line, i) => (
          <p key={i} className="absolute left-[303px] w-[428px] text-[20px] whitespace-nowrap text-ink" style={{ top: rowTop(i + 2), height: LINE_GAP, lineHeight: `${LINE_GAP - 4}px` }}>
            {line}
          </p>
        ))}
        <p className="absolute left-[303px] w-[330px] text-right font-display text-[24px] whitespace-nowrap text-wood-dark" style={{ top: rowTop(11), height: LINE_GAP, lineHeight: `${LINE_GAP - 4}px` }}>
          {openingLetter.from}
        </p>
        <div className="absolute" style={{ left: 648, top: rowTop(10) - 6 }}>
          <Owl size={80} />
        </div>
      </div>
    </>
  );
}

// A0-2 조용한 마을
export function QuietVillage() {
  return <SceneImage src="scene2-village" />;
}

// A0-3 빈 화단
export function EmptyGarden() {
  return (
    <>
      <SceneImage src="scene3-school" />
      <div className="opening-bob absolute" style={{ left: 800, top: 380, width: 150, height: 150 }}>
        <Owl size={150} />
      </div>
    </>
  );
}

// A0-4 학생의 그림자: 열린 문 뒤에서 누군가 고개를 내민다.
export function ShadowAtDoor() {
  return (
    <>
      <SceneImage src="scene4-door" />
      <div className="opening-bob absolute" style={{ left: 806, top: 470, width: 130, height: 130 }}>
        <Owl size={130} />
      </div>
    </>
  );
}

// A0-5 설탕 도둑: 실루엣의 학생이 돋보기로 물컵을 들여다본다.
export function SugarThief() {
  return (
    <>
      <SceneImage src="scene5-bear" />
      <p className="absolute w-[72px] -translate-x-1/2 text-center font-display text-[22px] leading-none text-wood-dark" style={{ left: 676, top: 436 }}>
        {copy.opening.sugar}
      </p>
    </>
  );
}

// A0-6 약속: 교장선생님이 빈 화단에 등불을 비춘다.
export function PromiseScene() {
  return (
    <>
      <SceneImage src="scene3-school" />
      <div className="opening-bob absolute" style={{ left: 800, top: 340, width: 150, height: 150 }}>
        <Owl size={150} />
      </div>
    </>
  );
}
