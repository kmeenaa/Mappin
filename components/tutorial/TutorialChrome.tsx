"use client";

import Image from "next/image";
import { useEffect } from "react";
import { copy } from "@/content/copy";
import { useTypedLength } from "@/components/session/DialogueBubble";
import { Icon } from "@/components/ui/Icon";
import { GuideOwl } from "@/components/world/GuideOwl";

type ChromeProps = {
  phase: number; // 지금 단계(0=시작 … 4=마무리)
  line: string; // 교장선생님의 말
  /** 말이 바뀔 때마다 처음부터 다시 타이핑한다(다시 보기에서도 바뀜) */
  lineKey: string;
  /** 대화창 위의 이름표. 기본은 "교장선생님" */
  tag?: string;
  /** 설명 예시(TU8): 실제 설명하기 화면처럼 대화창에 마이크와 "글로 써 보세요" 안내를 함께 보여 준다 */
  inputDemo?: boolean;
  /** 오른쪽 아래 큰 버튼의 글자. 기본은 "다음" */
  nextLabel?: string;
  /** 교장선생님을 눌러 보라고 작은 부엉이를 반짝이게 한다 (TU5) */
  guideHint?: boolean;
  onSkip: () => void;
  onReplay: () => void;
  onNext: () => void;
  onTypingChange?: (typing: boolean) => void;
};

const PILL = "rounded-full border-2 border-wood-light bg-paper shadow-[0_4px_10px_rgba(74,51,38,0.15)]";

// 튜토리얼 공통 틀 (Figma TU0~TU9): 왼쪽 위 건너뛰기, 오른쪽 위 진행 단계, 아래 작은 교장선생님과 큰 대화창, 다시 보기와 다음.
export function TutorialChrome({ phase, line, lineKey, tag = copy.tutorial.owlTag, inputDemo = false, nextLabel = copy.tutorial.next, guideHint = false, onSkip, onReplay, onNext, onTypingChange }: ChromeProps) {
  const typedCount = useTypedLength(lineKey, line);
  const total = Array.from(line).length;
  const typing = typedCount < total;
  useEffect(() => {
    onTypingChange?.(typing);
  }, [typing, onTypingChange]);

  return (
    <>
      <button type="button" onClick={onSkip} className={`absolute top-4 left-5 z-30 h-[43px] px-[18px] text-[15px] text-wood-dark hover:brightness-95 ${PILL}`}>
        {copy.tutorial.skip} →
      </button>

      <ol aria-label="진행 단계" className={`absolute top-4 right-5 z-30 flex h-11 items-center gap-1.5 px-4 font-display ${PILL}`}>
        <li className="rounded-full bg-sun px-2 py-0.5 text-[12px] text-ink">{copy.tutorial.progressBadge}</li>
        {copy.tutorial.phases.map((label, i) => (
          <li
            key={label}
            aria-current={i === phase ? "step" : undefined}
            className={`rounded-full px-2.5 py-0.5 text-[13px] whitespace-nowrap ${i === phase ? "bg-leaf-dark text-paper" : "text-ink-soft"}`}
          >
            {label}
          </li>
        ))}
      </ol>

      {/* 작은 교장선생님: 말하는 쪽이 아니라 곁에서 지켜보는 모습. 말은 큰 대화창이 한다 */}
      <div className="absolute top-[646px] left-5 z-20 flex w-[83px] flex-col items-center">
        {guideHint ? <span aria-hidden className="tutorial-motion absolute top-1 size-[80px] animate-ping rounded-full bg-chalk-yellow/60" /> : null}
        <GuideOwl fallback={<Image src="/images/guide-sun.svg" alt="" width={70} height={70} />} />
        <span className="-mt-3 text-[12px] text-ink-soft">{copy.tutorial.guideCaption}</span>
      </div>

      {/* 대화창: 실제 수업 화면의 DialogueBubble과 같은 크기와 모양(624×130, 이름표 24px) */}
      <div role="status" className="absolute bottom-8 left-[120px] z-20 h-[150px] w-[624px]">
        <div className="absolute top-5 left-0 h-[130px] w-[624px] rounded-[56px] border-[3px] border-cream bg-paper shadow-[0px_4px_12px_0px_#4a332626]" />
        <span className="absolute top-[-10px] left-10 -rotate-[4deg] rounded-full bg-leaf px-6 py-2 font-display text-[24px] leading-none whitespace-nowrap text-paper">
          {tag}
        </span>
        <div className="absolute top-[28px] left-14 flex h-[112px] w-[496px] flex-col justify-center">
          <p className="text-[20px] leading-[1.4] text-ink">
            <span aria-label={line}>{Array.from(line).slice(0, typedCount).join("")}</span>
          </p>
          {inputDemo && !typing ? <span className="mt-0.5 text-[15px] text-ink-soft underline">{copy.dialogue.writeHint}</span> : null}
        </div>
        {inputDemo ? (
          <span aria-hidden className="absolute top-[63px] right-6 flex h-11 w-11 items-center justify-center rounded-full bg-leaf-dark text-[20px] text-paper">
            <Icon name="mic" />
          </span>
        ) : null}
      </div>

      <div className="absolute right-8 bottom-8 z-30 flex">
        <button type="button" onClick={onReplay} className="flex h-14 w-[143px] items-center justify-center rounded-l-[28px] bg-cream pr-3 text-[18px] text-wood-dark hover:brightness-95">
          ↺ {copy.tutorial.replay}
        </button>
        <button type="button" onClick={onNext} className="flex h-14 min-w-[103px] items-center justify-center rounded-r-[28px] rounded-l-[6px] bg-leaf-dark px-6 text-[18px] text-paper hover:brightness-110">
          {nextLabel} ▶
        </button>
      </div>
    </>
  );
}
