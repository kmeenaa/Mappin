import Image from "next/image";

type SkyBackgroundProps = {
  children: React.ReactNode;
  /** "scene": 흐린 자연 풍경(기본). "flowers": 연두 바탕에 작은 꽃 무늬를 타일로 깐다(가입 화면) */
  variant?: "scene" | "flowers";
};

export function SkyBackground({ children, variant = "scene" }: SkyBackgroundProps) {
  return (
    <div className="relative flex min-h-dvh w-full flex-col items-stretch bg-sky overflow-clip">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {variant === "flowers" ? (
          // Figma 가입 배경(61:2871 flower_pattern) 한 장(1000px)을 줄여 이어 붙인다. 화면이 커져도 무늬 크기는 그대로다.
          <div
            className="absolute inset-0 bg-[#FFEBD7]"
            style={{ backgroundImage: "url(/images/bg-flowers.svg)", backgroundSize: "420px 420px", backgroundRepeat: "repeat" }}
          />
        ) : (
          <>
            {/* Figma 배경/장면: bg-scene.svg + 흐림 오버레이 */}
            <Image src="/images/bg-scene.svg" alt="" fill className="object-cover" priority />
            <div className="absolute inset-0 bg-paper/35" />
          </>
        )}
      </div>
      {children}
    </div>
  );
}
