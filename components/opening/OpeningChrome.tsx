"use client";

import { copy } from "@/content/copy";
import { useTypedLength } from "@/components/session/DialogueBubble";
import { Button } from "@/components/ui/Button";

const PILL = "rounded-full border-2 border-wood-light bg-paper shadow-[0_4px_10px_rgba(74,51,38,0.15)]";

// 왼쪽 위 "건너뛰기": 가입으로 간다(Figma A0 건너뛰기).
export function SkipButton({ onSkip }: { onSkip: () => void }) {
  return (
    <button type="button" onClick={onSkip} className={`absolute top-4 left-5 z-30 h-[43px] px-[18px] text-[15px] text-wood-dark hover:brightness-95 ${PILL}`}>
      {copy.opening.skip} →
    </button>
  );
}

// 오른쪽 아래 "다음 ▶" (튜토리얼과 같은 자리와 부품)
export function NextButton({ onNext }: { onNext: () => void }) {
  return (
    <div className="absolute right-8 bottom-8 z-30">
      <Button onClick={onNext}>{copy.opening.next} ▶</Button>
    </div>
  );
}

type DialogueProps = {
  /** 말한 사람 이름표. 해설이면 이름표를 달지 않는다 */
  tag?: string;
  line: string;
  /** 말이 바뀔 때마다 처음부터 다시 타이핑한다 */
  lineKey: string;
};

// 실제 수업 화면의 대화창과 같은 크기와 모양. 말이 다 나타나면 "다음이 있어요" 표시가 켜진다.
export function OpeningDialogue({ tag, line, lineKey }: DialogueProps) {
  const typedCount = useTypedLength(lineKey, line);
  const done = typedCount >= Array.from(line).length;
  return (
    <div role="status" className="absolute bottom-8 left-[120px] z-20 h-[150px] w-[624px]">
      <div className="absolute top-5 left-0 h-[130px] w-[624px] rounded-[56px] border-[3px] border-cream bg-paper shadow-[0px_4px_12px_0px_#4a332626]" />
      {tag ? (
        <span className="absolute top-[-10px] left-10 -rotate-[4deg] rounded-full bg-leaf px-6 py-2 font-display text-[24px] leading-none whitespace-nowrap text-paper">{tag}</span>
      ) : null}
      <div className="absolute top-[28px] left-14 flex h-[112px] w-[496px] items-center">
        <p className="text-[20px] leading-[1.4] text-ink">
          <span aria-label={line}>{Array.from(line).slice(0, typedCount).join("")}</span>
        </p>
      </div>
      {done ? <span aria-hidden className="opening-bob absolute top-[128px] left-[302px] size-0 border-x-[10px] border-t-[14px] border-x-transparent border-t-sun" /> : null}
    </div>
  );
}
