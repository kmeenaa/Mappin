import type { NodeProps } from "@xyflow/react";

export type BoxNodeData = {
  name: string;
  width: number;
  height: number;
  /** 이름표를 눌렀을 때: 이름 고치기, 지우기 모드에서는 상자 지우기 */
  onPress?: () => void;
  readOnly?: boolean;
};

// 상자. 이름 있는 카드 묶음을 둘러싼 흰 점선 테두리 (docs/screens.md B3, 시안 C2).
// 상자 안쪽 빈 곳은 눌리지 않게 두고, 이름표만 눌린다(안쪽 카드를 끌거나 누르는 데 방해되지 않도록).
export function BoxNode({ data }: NodeProps & { data: BoxNodeData }) {
  return (
    <div
      className="pointer-events-none relative rounded-2xl"
      style={{ width: data.width, height: data.height, border: "2px dashed var(--color-chalk)" }}
    >
      {data.readOnly ? (
        <span className="absolute -top-3.5 left-3 whitespace-nowrap rounded-full bg-chalk px-3 py-1 text-[14px] text-ink">{data.name}</span>
      ) : (
        <button
          type="button"
          onClick={data.onPress}
          className="pointer-events-auto absolute -top-3.5 left-3 whitespace-nowrap rounded-full bg-chalk px-3 py-1 text-[14px] text-ink"
        >
          {data.name}
        </button>
      )}
    </div>
  );
}
