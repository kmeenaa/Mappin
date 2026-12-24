// 화면 위쪽 가운데에 떠 있는 제목 알약 (Figma "학습계획표", "지난 판서", "보호자 화면").
export function TitlePill({ children }: { children: React.ReactNode }) {
  return (
    <h1 className="absolute top-3.5 left-1/2 z-20 -translate-x-1/2 rounded-full border-2 border-wood-light bg-paper px-5 py-1.5 font-display text-[22px] whitespace-nowrap text-ink shadow-[0px_4px_10px_0px_#4a332626]">
      {children}
    </h1>
  );
}
