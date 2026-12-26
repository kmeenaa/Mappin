import Image from "next/image";

type ReadyBarProps = {
  /** 채움 비율 0~1. 퍼센트, 개수, 빈칸은 보여주지 않고 너비만 바꾼다 (Figma 준비 바) */
  ratio: number;
  /** 등불 선을 넘어 끝까지 차면 반짝인다 */
  sparkle?: boolean;
};

const LANTERN_LINE = 0.8; // 등불 선 자리(80%). 이 선을 넘으면 판서하러 갈 수 있다

// 수업 준비 바. Figma 준비 바(55:991): 바탕 22px 알약, 채움은 sun, 80% 자리에 등불 선.
export function ReadyBar({ ratio, sparkle = false }: ReadyBarProps) {
  const clamped = Math.min(1, Math.max(0, ratio));
  return (
    <div className="relative h-11 w-full" role="img" aria-label="수업 준비">
      <div className="absolute top-4 right-0 left-0 h-[22px] overflow-hidden rounded-full border-2 border-wood-light bg-cream">
        <div
          className={`h-full rounded-full border-2 border-wood-light bg-sun transition-[width] duration-700 ease-out ${sparkle ? "animate-[ready-shine_1.4s_ease-in-out_infinite]" : ""}`}
          style={{ width: clamped === 0 ? 0 : `max(18px, ${clamped * 100}%)`, borderWidth: clamped === 0 ? 0 : undefined }}
        />
      </div>
      <div className="absolute top-2.5 h-[34px] w-1.5 bg-wood-dark" style={{ left: `${LANTERN_LINE * 100 - 0.3}%` }} />
      <div
        className={`absolute -top-1.5 h-[18px] w-[18px] transition-[filter] duration-500 ${clamped >= LANTERN_LINE ? "drop-shadow-[0_0_6px_#ffcf4a]" : ""}`}
        style={{ left: `calc(${LANTERN_LINE * 100}% - 8px)` }}
      >
        <Image src="/images/lantern-top.svg" alt="" width={10} height={5} className="absolute top-0.5 left-1/2 -translate-x-1/2" />
        <Image src="/images/lantern-body.svg" alt="" width={14} height={14} className="absolute top-[5px] left-0.5" />
      </div>
    </div>
  );
}
