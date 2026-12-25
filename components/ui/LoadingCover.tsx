"use client";

// 3D 장면이 준비되는 동안 화면 전체(도화지 밖 여백까지)를 덮는 안내. 배경도 함께 덮어서 준비 과정이 보이지 않는다.
export function LoadingCover({ message }: { message: string }) {
  return (
    <div role="status" className="absolute inset-0 z-50">
      <div aria-hidden className="absolute bg-[#fff6dd]" style={{ left: -3000, top: -3000, width: 7024, height: 6768 }} />
      <p className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-3 rounded-full border-2 border-wood-light bg-paper px-6 py-3 font-display text-xl text-wood-dark shadow-[0px_6px_16px_0px_#4a332633]">
        <span aria-hidden className="h-5 w-5 animate-spin rounded-full border-[3px] border-wood-light border-t-leaf-dark motion-reduce:animate-none" />
        {message}
      </p>
    </div>
  );
}
