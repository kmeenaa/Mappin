import Image from "next/image";

export function SkyBackground({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh w-full flex-col items-stretch bg-sky overflow-clip">
      {/* Figma 배경/장면: bg-scene.svg + 흐림 오버레이 */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <Image
          src="/images/bg-scene.svg"
          alt=""
          fill
          className="object-cover"
          priority
        />
        <div className="absolute inset-0 bg-paper/35" />
      </div>
      {children}
    </div>
  );
}
