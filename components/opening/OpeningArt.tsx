import Image from "next/image";
import type { CSSProperties } from "react";

// 오프닝 장면(Figma 8. 오프닝)의 그림 한 장. 1024 × 768 도화지(Stage) 안의 좌표로 둔다.
export function Art({ src, x, y, w, h, className = "", style }: { src: string; x: number; y: number; w: number; h: number; className?: string; style?: CSSProperties }) {
  return (
    <Image
      src={`/images/opening/${src}.svg`}
      alt=""
      aria-hidden
      width={w}
      height={h}
      unoptimized
      className={`pointer-events-none absolute max-w-none ${className}`}
      style={{ left: x, top: y, width: w, height: h, ...style }}
    />
  );
}

// 노란 반짝임 글자. 장면마다 크기와 자리가 다르다.
export function Sparkle({ x, y, size, className = "", delay = 0 }: { x: number; y: number; size: number; className?: string; delay?: number }) {
  return (
    <span aria-hidden className={`opening-twinkle pointer-events-none absolute font-display leading-none text-sun ${className}`} style={{ left: x, top: y, fontSize: size, animationDelay: `${delay}s` }}>
      ✦
    </span>
  );
}

// 화면 가로로 아주 넓게 깔리는 땅. 도화지 폭보다 넓은 화면에서도 끊기지 않는다.
export function Ground({ y, color }: { y: number; color: string }) {
  return <div aria-hidden className="pointer-events-none absolute" style={{ left: -3000, top: y, width: 7024, height: 3000, background: color }} />;
}
