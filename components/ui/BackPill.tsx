import { Icon } from "@/components/ui/Icon";

type BackPillProps = {
  label: string;
  onClick: () => void;
};

// 화면 왼쪽 위에 떠 있는 "처음으로" / "이전" 알약(왼쪽 화살표 아이콘 포함) 버튼 (Figma 가입과시작 시안).
export function BackPill({ label, onClick }: BackPillProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="absolute top-4 left-5 z-20 rounded-full border-2 border-wood-light bg-paper px-4 py-2 text-[15px] text-wood-dark shadow-[0px_4px_10px_0px_#4a332626] hover:brightness-95"
    >
      <Icon name="arrow-left" className="mr-1.5" />
      {label}
    </button>
  );
}
