import type { Board } from "@/lib/types";
import { placedBoard } from "@/lib/rules/placedBoard";

const FACE_W = 232;
const FACE_H = 124;
const PAD = 14;
const CARD_W = 44;
const CARD_H = 20;

// 지난 판서 목록에 쓰는 작은 칠판 그림. 카드 위치를 비율대로 줄여서 흰 막대로 보여준다.
export function MiniBoard({ board: fullBoard }: { board: Board }) {
  const board = placedBoard(fullBoard);
  const points = board.cards.map((c) => ({ id: c.id, x: c.x, y: c.y }));
  if (points.length === 0) return <svg width={FACE_W} height={FACE_H} aria-hidden />;

  const minX = Math.min(...points.map((p) => p.x));
  const maxX = Math.max(...points.map((p) => p.x));
  const minY = Math.min(...points.map((p) => p.y));
  const maxY = Math.max(...points.map((p) => p.y));
  const spanX = Math.max(maxX - minX, 1);
  const spanY = Math.max(maxY - minY, 1);
  const innerW = FACE_W - PAD * 2 - CARD_W;
  const innerH = FACE_H - PAD * 2 - CARD_H;
  const at = (p: { x: number; y: number }) => ({
    cx: PAD + CARD_W / 2 + ((p.x - minX) / spanX) * innerW,
    cy: PAD + CARD_H / 2 + ((p.y - minY) / spanY) * innerH,
  });
  const byId = new Map(points.map((p) => [p.id, at(p)]));

  return (
    <svg width={FACE_W} height={FACE_H} aria-hidden>
      {board.lines.map((line) => {
        const from = byId.get(line.from);
        const to = byId.get(line.to);
        if (!from || !to) return null;
        return <line key={line.id} x1={from.cx} y1={from.cy} x2={to.cx} y2={to.cy} stroke="#f4f7f2" strokeWidth={2} strokeLinecap="round" />;
      })}
      {board.cards.map((card) => {
        const pos = byId.get(card.id);
        if (!pos) return null;
        return <rect key={card.id} x={pos.cx - CARD_W / 2} y={pos.cy - CARD_H / 2} width={CARD_W} height={CARD_H} rx={5} fill="#fff9ea" />;
      })}
    </svg>
  );
}
