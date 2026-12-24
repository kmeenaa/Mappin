import { BaseEdge, EdgeLabelRenderer, getStraightPath, useInternalNode, type EdgeProps, type InternalNode, type Node } from "@xyflow/react";

export type LinkEdgeData = {
  label: string | null;
  onPress: () => void;
  highlighted?: boolean;
};

// 카드 테두리 위, 두 카드의 중심을 잇는 선이 실제로 뚫고 나오는 지점을 구한다.
// 카드마다 손잡이(Handle) 위치가 고정돼 있으면 옆에 나란히 둔 카드끼리 이을 때 선이 위아래로
// 굽어 보이므로, 손잡이 위치 대신 카드 네모 자체의 경계와 만나는 점을 써서 항상 자연스럽게 잇는다.
function getNodeIntersection(intersectionNode: InternalNode<Node>, targetNode: InternalNode<Node>) {
  const w = (intersectionNode.measured.width ?? 0) / 2;
  const h = (intersectionNode.measured.height ?? 0) / 2;
  const intersectionNodePosition = intersectionNode.internals.positionAbsolute;
  const targetPosition = targetNode.internals.positionAbsolute;

  const x2 = intersectionNodePosition.x + w;
  const y2 = intersectionNodePosition.y + h;
  const x1 = targetPosition.x + (targetNode.measured.width ?? 0) / 2;
  const y1 = targetPosition.y + (targetNode.measured.height ?? 0) / 2;

  const xx1 = (x1 - x2) / (2 * w) - (y1 - y2) / (2 * h);
  const yy1 = (x1 - x2) / (2 * w) + (y1 - y2) / (2 * h);
  const a = 1 / (Math.abs(xx1) + Math.abs(yy1) || 1);
  const xx3 = a * xx1;
  const yy3 = a * yy1;

  return { x: w * (xx3 + yy3) + x2, y: h * (-xx3 + yy3) + y2 };
}

export function LinkEdge({ id, source, target, sourceX, sourceY, targetX, targetY, markerStart, markerEnd, data }: EdgeProps & { data: LinkEdgeData }) {
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);

  let sx = sourceX;
  let sy = sourceY;
  let tx = targetX;
  let ty = targetY;
  if (sourceNode && targetNode) {
    const sourcePoint = getNodeIntersection(sourceNode, targetNode);
    const targetPoint = getNodeIntersection(targetNode, sourceNode);
    sx = sourcePoint.x;
    sy = sourcePoint.y;
    tx = targetPoint.x;
    ty = targetPoint.y;
  }

  const [path, labelX, labelY] = getStraightPath({ sourceX: sx, sourceY: sy, targetX: tx, targetY: ty });
  const hasLabel = Boolean(data.label);

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerStart={markerStart}
        markerEnd={markerEnd}
        interactionWidth={24}
        style={
          data.highlighted
            ? { stroke: "var(--color-chalk-yellow)", strokeWidth: 3, strokeDasharray: "7 5" }
            : { stroke: "var(--color-chalk)", strokeWidth: 2 }
        }
      />
      {hasLabel ? (
      <EdgeLabelRenderer>
        <button
          type="button"
          onClick={data.onPress}
          style={{
            position: "absolute",
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: "all",
          }}
          className="min-h-7 rounded-full bg-chalk-yellow px-3 py-1 text-[14px] text-ink"
        >
          {data.label}
        </button>
      </EdgeLabelRenderer>
      ) : null}
    </>
  );
}
