import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { Card } from "@/lib/types";

export type CardNodeData = {
  card: Card;
  isLinkFrom: boolean;
  isGroupSelected: boolean;
  isHighlighted?: boolean;
};

// 칠판 위의 카드 한 장. 선택 상태는 테두리 색으로, 메모는 작은 점으로 나타낸다 (docs/screens.md 3-6 접근성: 색만으로 구분하지 않음).
export function CardNode({ data }: NodeProps & { data: CardNodeData }) {
  const { card, isLinkFrom, isGroupSelected, isHighlighted } = data;

  return (
    <div
      className="relative flex min-h-11 min-w-14 items-center justify-center rounded-[10px] bg-paper px-[18px] py-[10px] text-center font-display text-[20px] text-ink drop-shadow-[0_2px_2px_rgba(74,51,38,0.12)]"
      style={{
        // 질문받기(C4): 질문한 선의 두 카드를 노란 점선으로 감싼다
        outline: isHighlighted ? "3px dashed var(--color-chalk-yellow)" : undefined,
        outlineOffset: isHighlighted ? 4 : undefined,
        border: `2px solid ${isLinkFrom ? "var(--color-coral)" : isGroupSelected ? "var(--color-leaf-dark)" : "var(--color-wood-light)"}`,
      }}
    >
      <Handle type="source" position={Position.Top} style={{ opacity: 0 }} />
      <Handle type="target" position={Position.Bottom} style={{ opacity: 0 }} />
      <span>{card.text}</span>
      {card.memo ? (
        <span aria-label="메모 있음" title={card.memo} className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-sun" />
      ) : null}
      {isLinkFrom ? <span className="absolute -bottom-5 text-xs text-coral">잇는 중</span> : null}
    </div>
  );
}
