"use client";

import Image from "next/image";
import { copy } from "@/content/copy";
import { openingLetter } from "@/content/guide";
import { Art, Ground, Sparkle } from "@/components/opening/OpeningArt";
import { TutorialOwl } from "@/components/world/TutorialOwl";

// 교장선생님 3D 모델. 모델이 안 뜨면 Figma의 2D 그림을 대신 보여 준다(수업을 막지 않는다).
function Owl({ size }: { size: number }) {
  return <TutorialOwl size={size} fallback={<Art src="owl" x={0} y={0} w={size} h={size} />} />;
}

// 장면별 하늘색(위→아래)과 별 개수. Figma 8. 오프닝의 A0-1~A0-6.
export const SCENE_SKY: Record<1 | 2 | 3 | 4 | 5 | 6, { className: string; stars: number }> = {
  1: { className: "bg-gradient-to-b from-[#11162a] to-[#28305a]", stars: 40 },
  2: { className: "bg-gradient-to-b from-[#2c3561] to-[#6a6a92]", stars: 30 },
  3: { className: "bg-gradient-to-b from-[#232b52] to-[#4b5580]", stars: 26 },
  4: { className: "bg-gradient-to-b from-[#2a2f52] to-[#4a5078]", stars: 14 },
  5: { className: "bg-gradient-to-b from-[#2b2440] to-[#4a3a4e]", stars: 0 },
  6: { className: "bg-gradient-to-b from-[#232b52] to-[#4b5580]", stars: 26 },
};

const SOIL_GRAINS = [
  [312, 498],
  [356.44, 510],
  [400.89, 522],
  [445.33, 498],
  [489.78, 510],
  [534.22, 522],
  [578.67, 498],
  [623.11, 510],
  [667.56, 522],
] as const;

// A0-1 편지(닫힘): 등불이 켜지고 편지가 떨어진다. onOpen은 편지를 눌렀을 때.
export function LetterClosed({ onOpen }: { onOpen: () => void }) {
  return (
    <>
      <Art src="lantern-glow-big" x={332} y={10} w={360} h={360} />
      <div className="opening-bob absolute" style={{ left: 482, top: 130, width: 60, height: 90 }}>
        <Art src="lantern-big" x={0} y={0} w={60} h={90} />
      </div>
      {[470, 510, 550].map((x, i) => (
        <div key={x} aria-hidden className="opening-streak absolute h-10 w-1 rounded-[2px] bg-chalk" style={{ left: x, top: 250 + i * 8, animationDelay: `${i * 0.15}s` }} />
      ))}
      <div className="opening-drop absolute" style={{ left: 375.28, top: 330, width: 255.41, height: 184.21 }}>
        <button type="button" onClick={onOpen} aria-label={copy.opening.letterOpenLabel} className="absolute inset-0 flex items-center justify-center">
          <span className="block rotate-6">
            <span className="relative block h-[160px] w-[240px] overflow-clip rounded-[16px] bg-paper shadow-[0px_10px_30px_0px_#00000059]">
              <Art src="envelope-flap" x={0} y={0} w={240} h={96} />
              <Art src="envelope-seal" x={100} y={62} w={40} h={40} />
              <Image src="/images/note-sprout.svg" alt="" aria-hidden width={28} height={20} className="absolute top-[72px] left-[106px] h-5 w-7" />
            </span>
          </span>
        </button>
      </div>
      <p className="opening-fade absolute top-[560px] left-[403.5px] rounded-full border-[1.5px] border-chalk bg-white/12 px-5 py-2.5 text-[18px] whitespace-nowrap text-chalk">
        {copy.opening.letterHint}
      </p>
    </>
  );
}

// A0-1 편지(펼침)
export function LetterOpen() {
  return (
    <>
      <Art src="lantern-glow-corner" x={-100} y={-100} w={380} h={380} />
      <div className="opening-bob absolute" style={{ left: 60, top: 36, width: 48, height: 72 }}>
        <Art src="lantern-small" x={0} y={0} w={48} h={72} />
      </div>
      <div className="opening-letter absolute top-[44px] left-[252px] h-[620px] w-[520px] rounded-[12px] border-4 border-wood-light bg-paper shadow-[0px_12px_36px_0px_#00000059]">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} aria-hidden className="absolute left-10 h-[1.5px] w-[440px] bg-cream" style={{ top: 102 + i * 38 }} />
        ))}
        <p className="absolute top-[36px] left-12 font-display text-[30px] leading-none whitespace-nowrap text-wood-dark">{openingLetter.to}</p>
        <div className="absolute top-[94px] left-12 w-[430px] text-[20px] text-ink">
          {openingLetter.body.map((line, i) => (
            <p key={i} className="min-h-[38px] leading-[38px]">
              {line}
            </p>
          ))}
        </div>
        <p className="absolute top-[544px] right-[120px] w-[220px] text-right font-display text-[24px] leading-none text-wood-dark">{openingLetter.from}</p>
        <div className="absolute" style={{ left: 416, top: 518 }}>
          <Owl size={72} />
        </div>
      </div>
    </>
  );
}

// 숲속 학교와 화단(A0-3, A0-6 공통)
function SchoolYard({ lit }: { lit: boolean }) {
  return (
    <>
      <Art src="school-glow" x={160} y={40} w={720} h={580} />
      <Ground y={470} color="#5d7f57" />
      <Art src="school" x={292} y={140} w={440} h={330} />
      <div aria-hidden className="absolute h-[92px] w-[480px] rounded-[30px] border-[5px] border-wood-dark bg-wood" style={{ left: 272, top: 468 }} />
      <div aria-hidden className="absolute h-[62px] w-[448px] rounded-[22px] bg-[#6b4a33]" style={{ left: 288, top: 482 }} />
      {SOIL_GRAINS.map(([x, y]) => (
        <Art key={x} src="soil-grain" x={x} y={y} w={8} h={6} />
      ))}
      {lit ? <Art src="lantern-beam" x={0} y={0} w={1024} h={768} /> : null}
    </>
  );
}

// A0-2 조용한 마을
export function QuietVillage() {
  return (
    <>
      <Art src="moon-glow" x={780} y={0} w={210} h={210} />
      <Art src="moon" x={840} y={60} w={90} h={90} />
      <Art src="hill-left" x={-200} y={300} w={800} h={300} />
      <Art src="hill-right" x={450} y={280} w={900} h={320} />
      <Ground y={420} color="#4f6b4f" />
      <Art src="road" x={0} y={408} w={1024} h={360} />
      <Art src="school-glow-small" x={410} y={220} w={210} h={180} />
      <Art src="school-small" x={470} y={284} w={96.8} h={72.6} />
      <Art src="house-1" x={60} y={330} w={238} h={238} />
      <Art src="house-2" x={250} y={390} w={187} h={187} />
      <Art src="house-3" x={760} y={350} w={229.5} h={229.5} />
      <div className="absolute" style={{ left: 182, top: 528, width: 114.2, height: 57.2 }}>
        <div className="absolute inset-0 flex -rotate-6 items-center justify-center rounded-[6px] bg-paper text-center text-[13px] leading-[17px] font-semibold text-ink">
          <span>
            {copy.opening.noteLines[0]}
            <br />
            {copy.opening.noteLines[1]}
          </span>
        </div>
      </div>
    </>
  );
}

// A0-3 빈 화단
export function EmptyGarden() {
  return (
    <>
      <SchoolYard lit={false} />
      <div className="opening-bob absolute" style={{ left: 770, top: 330, width: 150, height: 150 }}>
        <Owl size={150} />
      </div>
    </>
  );
}

// A0-4 학생의 그림자: 학교 문이 반쯤 열리고 실루엣만 보인다.
export function ShadowAtDoor() {
  return (
    <>
      <Ground y={680} color="#5d7f57" />
      <div aria-hidden className="absolute rounded-[28px] bg-[#cdb98f]" style={{ left: 120, top: 60, width: 784, height: 620 }} />
      <div aria-hidden className="absolute rounded-b-[28px] bg-[#b88d5f]" style={{ left: 120, top: 520, width: 784, height: 160 }} />
      <div aria-hidden className="absolute rounded-[140px] bg-wood-dark" style={{ left: 372, top: 110, width: 280, height: 470 }} />
      <Art src="door-inside" x={392} y={130} w={240} h={450} />
      <Art src="door-open" x={542} y={130} w={110} h={450} className="opening-door" style={{ transformOrigin: "right center" }} />
      <Sparkle x={352} y={190} size={26} />
      <Sparkle x={330} y={250} size={26} delay={0.5} />
      <Sparkle x={660} y={170} size={26} delay={1} />
      <div className="opening-bob absolute" style={{ left: 770, top: 430, width: 130, height: 130 }}>
        <Owl size={130} />
      </div>
    </>
  );
}

// A0-5 설탕 도둑: 실루엣의 학생이 돋보기로 물컵을 들여다본다.
export function SugarThief() {
  return (
    <>
      <Art src="sugar-glow" x={220} y={-40} w={600} h={600} />
      <Art src="window" x={90} y={70} w={160} h={140} />
      <Art src="student-silhouette" x={350} y={150} w={300} h={387.5} />
      <div className="opening-sway absolute" style={{ left: 520, top: 300, width: 130, height: 130, transformOrigin: "20% 20%" }}>
        <Art src="magnifier" x={0} y={0} w={130} h={130} />
      </div>
      <div aria-hidden className="absolute h-10 w-[624px] rounded-[16px] border-4 border-wood bg-wood-light" style={{ left: 200, top: 470 }} />
      <div aria-hidden className="absolute h-[110px] w-6 rounded-[6px] bg-wood" style={{ left: 250, top: 508 }} />
      <div aria-hidden className="absolute h-[110px] w-6 rounded-[6px] bg-wood" style={{ left: 750, top: 508 }} />
      <Art src="glass" x={470} y={352} w={90} h={120} />
      <Art src="sugar-bag" x={640} y={378} w={80} h={96} />
      <p className="absolute w-[72px] -translate-x-1/2 text-center font-display text-[20px] leading-none text-wood-dark" style={{ left: 680, top: 420 }}>
        {copy.opening.sugar}
      </p>
      <p aria-hidden className="opening-pop absolute font-display text-[72px] leading-none whitespace-nowrap text-sun" style={{ left: 300, top: 150 }}>
        !
      </p>
    </>
  );
}

// A0-6 약속: 교장선생님이 빈 화단에 등불을 비춘다.
export function PromiseScene() {
  return (
    <>
      <SchoolYard lit />
      {[
        [340, 440, 22],
        [430, 420, 16],
        [520, 436, 24],
        [610, 418, 16],
        [690, 440, 20],
      ].map(([x, y, size], i) => (
        <Sparkle key={x} x={x} y={y} size={size} delay={i * 0.4} />
      ))}
      <div className="opening-bob absolute" style={{ left: 770, top: 300, width: 150, height: 150 }}>
        <Owl size={150} />
      </div>
    </>
  );
}
