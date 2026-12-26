// Mappin 로고(Figma 73:2955): 흰 글자에 굵은 윤곽선(학교 지붕의 붉은색). 글자 크기에 비례해 윤곽선이 굵어진다.
export function Logo({ name, size, className = "" }: { name: string; size: number; className?: string }) {
  return (
    <span
      className={`font-display leading-none text-paper select-none ${className}`}
      style={{
        fontSize: size,
        WebkitTextStroke: `${size * 0.2}px #c94a44`,
        paintOrder: "stroke fill",
        strokeLinejoin: "round",
      }}
    >
      {name}
    </span>
  );
}
