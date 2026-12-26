// 시안(Figma 아이콘 모음)의 아이콘. 색은 글자색(currentColor)을 따라가므로, 쓰는 곳에서 text-* 색을 정하면 된다.
// 파일은 public/icons/<이름>.svg 이다.
export type IconName =
  | "mic"
  | "stop"
  | "pencil"
  | "bulb"
  | "eye"
  | "crayon"
  | "book"
  | "notebook"
  | "search"
  | "calendar"
  | "smile"
  | "tree"
  | "gear"
  | "house"
  | "hands"
  | "lock"
  | "trash"
  | "moon"
  | "mail"
  | "drop"
  | "undo"
  | "redo"
  | "arrow-left"
  | "check";

export function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  const url = `url(/icons/${name}.svg)`;
  return (
    <span
      aria-hidden
      className={`inline-block size-[1.15em] shrink-0 bg-current align-[-0.2em] ${className}`}
      style={{
        WebkitMaskImage: url,
        maskImage: url,
        WebkitMaskSize: "contain",
        maskSize: "contain",
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
        WebkitMaskPosition: "center",
        maskPosition: "center",
      }}
    />
  );
}
