"use client";

import {
  ReactFlow,
  ReactFlowProvider,
  MarkerType,
  SelectionMode,
  useNodesState,
  useEdgesState,
  useReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import type { Board, Card, Box } from "@/lib/types";
import type { BoardMode } from "@/stores/boardStore";
import { CardNode, type CardNodeData } from "@/components/board/CardNode";
import { BoxNode, type BoxNodeData } from "@/components/board/BoxNode";
import { LinkEdge, type LinkEdgeData } from "@/components/board/LinkEdge";
import { useStageScale } from "@/components/ui/Stage";

const CARD_WIDTH = 96;
const CARD_HEIGHT = 48;
const BOX_PADDING = 28;

const nodeTypes = { card: CardNode, box: BoxNode };
const edgeTypes = { link: LinkEdge };

// 다른 상자를 품은 상자는 안쪽 상자보다 한 겹씩 더 크게 그린다(묶은 것을 또 묶었을 때).
const BOX_NEST_STEP = 24;
function boxNestLevel(boxes: Box[], index: number, memo: Map<number, number>): number {
  const cached = memo.get(index);
  if (cached !== undefined) return cached;
  const ids = new Set(boxes[index].cardIds);
  let level = 0;
  boxes.forEach((other, j) => {
    if (j === index) return;
    // other가 index 안에 들어 있으면(같은 묶음이면 먼저 만든 쪽이 안쪽) index는 other보다 한 겹 크다.
    const inside = other.cardIds.every((id) => ids.has(id));
    const strictlyInside = inside && (other.cardIds.length < boxes[index].cardIds.length || j < index);
    if (strictlyInside) level = Math.max(level, boxNestLevel(boxes, j, memo) + 1);
  });
  memo.set(index, level);
  return level;
}

function computeBoxRect(cards: Card[], cardIds: string[], padding = BOX_PADDING) {
  const members = cards.filter((card) => cardIds.includes(card.id));
  if (members.length === 0) return { x: 0, y: 0, width: CARD_WIDTH + padding * 2, height: CARD_HEIGHT + padding * 2 };
  const minX = Math.min(...members.map((card) => card.x)) - padding;
  const minY = Math.min(...members.map((card) => card.y)) - padding;
  const maxX = Math.max(...members.map((card) => card.x + CARD_WIDTH)) + padding;
  const maxY = Math.max(...members.map((card) => card.y + CARD_HEIGHT)) + padding;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

type BoardCanvasProps = {
  board: Board;
  mode: BoardMode;
  groupSelection: string[];
  linkFrom: string | null;
  onCardTap: (card: Card) => void;
  onCardMove: (cardId: string, x: number, y: number) => void;
  /** 묶기 모드에서 올가미(드래그 상자)로 고른 카드 id 목록이 바뀔 때마다 부른다. */
  onGroupSelectionChange: (cardIds: string[]) => void;
  onLinkCardTap: (cardId: string) => void;
  onLinkTap: (lineId: string) => void;
  /** 상자 이름표를 눌렀을 때(이름 고치기, 지우기 모드에서는 상자 지우기) */
  onBoxTap?: (boxId: string) => void;
  /** 묶기 모드에서 올가미를 놓았을 때, 올가미에 걸린 카드 id 목록 */
  onGroupLassoEnd?: (cardIds: string[]) => void;
  /** 설명하기(C3)에서 쓴다: 보기만 하고 고칠 수 없다. */
  readOnly?: boolean;
  /** 질문받기(C4)에서 쓴다: 이 선과 그 양쪽 카드를 노란 점선으로 강조한다. */
  highlightLineId?: string | null;
  /** 튜토리얼에서 쓴다: 카드가 늘어도 화면을 맞추지 않고 처음 자리(왼쪽 위, 시안 크기)에 그대로 둔다. */
  fixedView?: boolean;
};

export type BoardCanvasHandle = {
  fitView: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
};

function buildNodes(
  board: Board,
  mode: BoardMode,
  groupSelection: string[],
  linkFrom: string | null,
  readOnly: boolean,
  onBoxTap: (boxId: string) => void,
  highlightCardIds: string[] = [],
): Node[] {
  const nodes: Node[] = [];
  const nestMemo = new Map<number, number>();

  board.boxes.forEach((box, index) => {
    const rect = computeBoxRect(board.cards, box.cardIds, BOX_PADDING + boxNestLevel(board.boxes, index, nestMemo) * BOX_NEST_STEP);
    nodes.push({
      id: box.id,
      type: "box",
      position: { x: rect.x, y: rect.y },
      data: { name: box.name, width: rect.width, height: rect.height, onPress: () => onBoxTap(box.id), readOnly } satisfies BoxNodeData,
      draggable: false,
      selectable: false,
      // 상자 바탕은 클릭을 통과시킨다. 겹친 상자의 안쪽 이름표나 그 안의 카드가 가려지지 않게 하고, 이름표만 누른다.
      style: { pointerEvents: "none" },
      zIndex: 0,
    });
  });

  for (const card of board.cards) {
    const isGroupSelected = mode === "group" && groupSelection.includes(card.id);
    nodes.push({
      id: card.id,
      type: "card",
      position: { x: card.x, y: card.y },
      data: {
        card,
        isLinkFrom: linkFrom === card.id,
        isGroupSelected,
        isHighlighted: highlightCardIds.includes(card.id),
      } satisfies CardNodeData,
      draggable: !readOnly && mode === "move",
      selectable: !readOnly,
      // 카드를 다시 만들 때 선택 표시를 지우면 react-flow가 "선택이 풀렸다"고 알려 와서, 올가미로 고른 카드가
      // 고르자마자 풀리는 일이 반복된다. 우리가 아는 선택 목록을 그대로 실어 보낸다.
      selected: isGroupSelected,
      zIndex: 1,
    });
  }

  return nodes;
}

function buildEdges(board: Board, onLinkTap: (lineId: string) => void, highlightLineId: string | null = null): Edge[] {
  return board.lines.map((line) => ({
    id: line.id,
    source: line.from,
    target: line.to,
    type: "link",
    markerEnd: line.direction === "backward" ? undefined : { type: MarkerType.ArrowClosed, color: "var(--color-chalk)" },
    markerStart: line.direction === "backward" || line.direction === "both" ? { type: MarkerType.ArrowClosed, color: "var(--color-chalk)" } : undefined,
    data: { label: line.label, onPress: () => onLinkTap(line.id), highlighted: line.id === highlightLineId } satisfies LinkEdgeData,
  }));
}

const noop = () => {};

type InnerProps = BoardCanvasProps & { viewScale: number };

function BoardCanvasInner(
  {
    board,
    mode,
    groupSelection,
    linkFrom,
    onCardTap,
    onCardMove,
    onGroupSelectionChange,
    onLinkCardTap,
    onLinkTap,
    onBoxTap = noop,
    onGroupLassoEnd = noop,
    readOnly = false,
    highlightLineId = null,
    fixedView = false,
    viewScale,
  }: InnerProps,
  ref: React.ForwardedRef<BoardCanvasHandle>,
) {
  const highlightedLine = board.lines.find((line) => line.id === highlightLineId);
  const highlightCardIds = highlightedLine ? [highlightedLine.from, highlightedLine.to] : [];
  const highlightKey = highlightCardIds.join(",");
  const [nodes, setNodes, onNodesChange] = useNodesState(buildNodes(board, mode, groupSelection, linkFrom, readOnly, onBoxTap, highlightCardIds));
  const [edges, setEdges, onEdgesChange] = useEdgesState(buildEdges(board, onLinkTap, highlightLineId));
  const reactFlow = useReactFlow();
  // 노드를 다시 그릴 때마다 react-flow가 선택 변화를 다시 알려, 똑같은 목록이어도 매번 store를
  // 갱신하면 "다시 그리기 → 다시 알림"이 끝없이 돈다(무한 리렌더). 실제로 달라졌을 때만 올린다.
  const lastReportedSelection = useRef<string>("");
  // onSelectionChange는 카드를 하나씩 눌러도 react-flow 내부적으로 매번 불린다. 그런데 우리는
  // 올가미(드래그 상자)로 고를 때만 이 알림을 쓰고, 하나씩 누르는 건 onNodeClick이 직접 처리한다.
  // 안 그러면 다시 그릴 때마다 "선택된 게 없다"는 알림이 뒤따라와서 방금 고른 카드가 바로 풀린다.
  const isBoxDragging = useRef(false);

  // 카드/상자/선수가 바뀌면(놓기, 묶기, 잇기, 되돌리기 등) 캔버스를 store 기준으로 다시 그린다.
  useEffect(() => {
    // 새로 만든 노드에는 크기(measured)가 비어 있다. 그 사이 올가미가 "크기 없는 카드는 전부 안에 있다"고 보고
    // 모든 카드를 골라 버리므로, 이미 잰 크기를 그대로 이어 붙인다.
    setNodes((previous) => {
      const known = new Map(previous.map((node) => [node.id, node]));
      return buildNodes(board, mode, groupSelection, linkFrom, readOnly, onBoxTap, highlightCardIds).map((node) => {
        const old = known.get(node.id);
        return old ? { ...node, measured: old.measured, width: old.width, height: old.height } : node;
      });
    });
    setEdges(buildEdges(board, onLinkTap, highlightLineId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, mode, groupSelection, linkFrom, readOnly, highlightLineId, highlightKey]);

  useImperativeHandle(ref, () => ({
    fitView: () => reactFlow.fitView({ duration: 300, maxZoom: viewScale }),
    zoomIn: () => reactFlow.zoomIn({ duration: 200 }),
    zoomOut: () => reactFlow.zoomOut({ duration: 200 }),
    resetZoom: () => reactFlow.zoomTo(viewScale, { duration: 200 }),
  }));

  const proOptions = useMemo(() => ({ hideAttribution: true }), []);

  // 창 크기가 달라져 도화지 배율이 바뀌면 카드가 같은 크기로 보이도록 다시 맞춘다.
  // 카드가 이미 있으면(이어 하기) 한 번 맞춰 보여준다. 카드가 없을 땐 확대율만 시안 크기로 둔다.
  // 카드를 하나 놓았다고 그 카드에 맞춰 2배로 확대되면 다음 카드가 화면 밖으로 밀려나므로, 맞출 때도 1배(시안 크기)를 넘기지 않는다.
  const cardCountRef = useRef(0);
  useEffect(() => {
    cardCountRef.current = board.cards.length;
  }, [board.cards.length]);
  useEffect(() => {
    if (fixedView || cardCountRef.current === 0) {
      reactFlow.setViewport({ x: 0, y: 0, zoom: viewScale });
      return;
    }
    reactFlow.fitView({ duration: 0, maxZoom: viewScale });
  }, [viewScale, reactFlow, fixedView]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      proOptions={proOptions}
      // 브라우저가 다크 모드이면 react-flow가 스스로 바탕을 거의 검게(#141414) 칠한다. 칠판 색이 그대로 보이게 투명으로 고정한다.
      style={{ background: "transparent" }}
      defaultViewport={{ x: 0, y: 0, zoom: viewScale }}
      fitViewOptions={{ padding: 0.12, maxZoom: viewScale }}
      minZoom={0.4 * viewScale}
      maxZoom={2 * viewScale}
      nodesDraggable={!readOnly}
      nodesConnectable={false}
      elementsSelectable={!readOnly}
      // 묶기 모드에서는 끌어서 올가미(상자)로 한 번에 여러 카드를 고른다. 화면을 미는 동작은 그동안 끈다.
      panOnDrag={!readOnly && mode === "group" ? false : true}
      selectionOnDrag={!readOnly && mode === "group"}
      selectionMode={SelectionMode.Partial}
      onSelectionStart={() => {
        isBoxDragging.current = true;
      }}
      onSelectionEnd={() => {
        isBoxDragging.current = false;
        // 올가미를 놓으면 걸린 카드로 바로 상자 이름 창을 연다.
        const ids = lastReportedSelection.current ? lastReportedSelection.current.split(",") : [];
        lastReportedSelection.current = "";
        if (!readOnly && mode === "group" && ids.length > 0) onGroupLassoEnd(ids);
      }}
      onEdgeClick={(_event, edge) => {
        if (!readOnly) onLinkTap(edge.id);
      }}
      onSelectionChange={({ nodes: selected }) => {
        if (readOnly || mode !== "group" || !isBoxDragging.current) return;
        const ids = selected.filter((n) => n.type === "card").map((n) => n.id);
        const key = [...ids].sort().join(",");
        if (key === lastReportedSelection.current) return;
        lastReportedSelection.current = key;
        onGroupSelectionChange(ids);
      }}
      onNodeDragStop={(_event, node) => {
        if (readOnly || node.type !== "card") return;
        onCardMove(node.id, node.position.x, node.position.y);
      }}
      onNodeClick={(_event, node) => {
        if (readOnly || node.type !== "card") return;
        const card = board.cards.find((c) => c.id === node.id);
        if (!card) return;
        // 묶기 모드는 올가미로만 고른다(카드를 하나씩 눌러 고르지 않는다).
        if (mode === "group") return;
        if (mode === "link") {
          onLinkCardTap(card.id);
        } else {
          onCardTap(card);
        }
      }}
    />
  );
}

const BoardCanvasInnerWithRef = forwardRef(BoardCanvasInner);

// 도화지(Stage)는 화면 크기에 맞춰 CSS로 늘리고 줄이는데, react-flow는 그 배율을 몰라서 카드를 끌 때
// 손가락보다 더 많이 움직인다. 그래서 캔버스는 배율만큼 크게 만든 뒤 1/배율로 줄여 겉보기 크기를 그대로 두고,
// 카드가 시안 크기로 보이도록 react-flow 자체 확대율에 배율을 곱한다.
export const BoardCanvas = forwardRef<BoardCanvasHandle, BoardCanvasProps>(function BoardCanvas(props, ref) {
  const scale = useStageScale();
  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        style={{
          width: `${scale * 100}%`,
          height: `${scale * 100}%`,
          transform: `scale(${1 / scale})`,
          transformOrigin: "top left",
        }}
      >
        <ReactFlowProvider>
          <BoardCanvasInnerWithRef {...props} viewScale={scale} ref={ref} />
        </ReactFlowProvider>
      </div>
    </div>
  );
});
