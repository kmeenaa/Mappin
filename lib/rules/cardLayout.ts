import { CARD_HEIGHT, CARD_WIDTH } from "@/lib/rules/boxGeometry";
import type { Card } from "@/lib/types";

// 칠판 위 카드 간격 규칙 (docs/screens.md C2).
// - 카드끼리는 완전히 겹치지 않게, 적어도 이만큼 떨어뜨린다.
// - 잇기로 이은 두 카드는 선 위의 말이 보이도록 적어도 이만큼 떨어뜨린다.
export const MIN_CARD_GAP = 5;
export const MIN_LINK_GAP = 100;

// 칠판 면(648x500) 안에서 카드의 왼쪽 위가 있을 수 있는 범위
const BOUNDS = { minX: 0, minY: 0, maxX: 648 - CARD_WIDTH, maxY: 500 - CARD_HEIGHT };

type Point = { x: number; y: number };

/** 두 카드 테두리 사이의 거리. 겹치면 0 */
export function cardGap(a: Point, b: Point): number {
  const gapX = Math.max(0, Math.abs(a.x - b.x) - CARD_WIDTH);
  const gapY = Math.max(0, Math.abs(a.y - b.y) - CARD_HEIGHT);
  return Math.hypot(gapX, gapY);
}

function collides(cards: Card[], ignoreId: string | null, at: Point, gap: number): boolean {
  return cards.some((c) => c.id !== ignoreId && cardGap(c, at) < gap);
}

function inBounds(p: Point): boolean {
  return p.x >= BOUNDS.minX && p.x <= BOUNDS.maxX && p.y >= BOUNDS.minY && p.y <= BOUNDS.maxY;
}

const ANGLES = Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2);

/** 가장 가까운 빈 자리를 찾는다: 놓으려는 자리부터 점점 멀리. 칠판 안을 먼저 찾고, 없으면 밖도 본다 */
function nearestFree(cards: Card[], ignoreId: string | null, want: Point, isOk: (p: Point) => boolean): Point {
  for (const limitBounds of [true, false]) {
    for (let r = 0; r <= 700; r += 4) {
      let best: Point | null = null;
      let bestDist = Infinity;
      for (const angle of r === 0 ? [0] : ANGLES) {
        const p = { x: Math.round(want.x + Math.cos(angle) * r), y: Math.round(want.y + Math.sin(angle) * r) };
        if (limitBounds && !inBounds(p)) continue;
        if (collides(cards, ignoreId, p, MIN_CARD_GAP) || !isOk(p)) continue;
        const d = Math.hypot(p.x - want.x, p.y - want.y);
        if (d < bestDist) {
          best = p;
          bestDist = d;
        }
      }
      if (best) return best;
    }
  }
  return want;
}

/** 놓으려는 자리가 다른 카드와 겹치면(5px 안) 가장 가까운 빈 자리로 옮긴다 */
export function freePosition(cards: Card[], cardId: string | null, x: number, y: number): Point {
  if (!collides(cards, cardId, { x, y }, MIN_CARD_GAP)) return { x, y };
  return nearestFree(cards, cardId, { x, y }, () => true);
}

/**
 * 잇기로 이은 두 카드가 100px 넘게 떨어지도록, 뒤에 고른 카드(to)를 가장 적게 움직여 옮긴다.
 * 이미 충분히 떨어져 있으면 그대로 둔다. 옮길 필요가 없으면 null.
 */
export function separateForLink(cards: Card[], fromId: string, toId: string): Point | null {
  const from = cards.find((c) => c.id === fromId);
  const to = cards.find((c) => c.id === toId);
  if (!from || !to || cardGap(from, to) >= MIN_LINK_GAP) return null;
  const moved = nearestFree(cards, toId, { x: to.x, y: to.y }, (p) => cardGap(from, p) >= MIN_LINK_GAP);
  return moved.x === to.x && moved.y === to.y ? null : moved;
}
