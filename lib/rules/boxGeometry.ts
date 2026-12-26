import type { Board, Box, Card } from "@/lib/types";

// 상자(묶음)의 크기와 겹: 상자는 안에 든 카드를 둘러싸는 모양으로 그린다 (docs/screens.md C2 "묶기").
export const CARD_WIDTH = 96;
export const CARD_HEIGHT = 48;
export const BOX_PADDING = 28;
// 다른 상자를 품은 상자는 안쪽 상자보다 한 겹씩 더 크게 그린다(묶은 것을 또 묶었을 때).
export const BOX_NEST_STEP = 24;

export function boxNestLevel(boxes: Box[], index: number, memo: Map<number, number>): number {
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

export function computeBoxRect(cards: Card[], cardIds: string[], padding = BOX_PADDING) {
  const members = cards.filter((card) => cardIds.includes(card.id));
  if (members.length === 0) return { x: 0, y: 0, width: CARD_WIDTH + padding * 2, height: CARD_HEIGHT + padding * 2 };
  const minX = Math.min(...members.map((card) => card.x)) - padding;
  const minY = Math.min(...members.map((card) => card.y)) - padding;
  const maxX = Math.max(...members.map((card) => card.x + CARD_WIDTH)) + padding;
  const maxY = Math.max(...members.map((card) => card.y + CARD_HEIGHT)) + padding;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/**
 * 카드를 (x, y)로 옮겨 놓았을 때 묶음을 맞춘다. `before`는 옮기기 전의 판서로, 아이가 보고 있던 상자 모양을 기준으로 한다.
 * - 카드의 가운데가 어떤 상자 안에 들어갔으면 그 상자에 함께 묶는다(상자 안의 상자면 바깥 상자에도).
 * - 이미 든 상자 밖으로 끌어냈으면 그 상자에서 뺀다. 상자에 카드가 그것 하나뿐이면 그대로 둔다.
 */
export function boxesAfterCardDrop(before: Board, cardId: string, x: number, y: number): Box[] {
  if (!before.cards.some((c) => c.id === cardId)) return before.boxes;
  const centerX = x + CARD_WIDTH / 2;
  const centerY = y + CARD_HEIGHT / 2;
  const memo = new Map<number, number>();
  return before.boxes.map((box, index) => {
    const member = box.cardIds.includes(cardId);
    if (member && box.cardIds.length === 1) return box;
    const rect = computeBoxRect(before.cards, box.cardIds, BOX_PADDING + boxNestLevel(before.boxes, index, memo) * BOX_NEST_STEP);
    const inside = centerX >= rect.x && centerX <= rect.x + rect.width && centerY >= rect.y && centerY <= rect.y + rect.height;
    if (member) return inside ? box : { ...box, cardIds: box.cardIds.filter((id) => id !== cardId) };
    return inside ? { ...box, cardIds: [...box.cardIds, cardId] } : box;
  });
}
