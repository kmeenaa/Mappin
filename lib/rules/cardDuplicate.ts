import type { Card } from "@/lib/types";

// 띄어쓰기만 다른 카드가 있는지 찾는다 (docs/screens.md C1 "P1").
// 글자 자체가 다르면(동의어 등) 찾지 않는다 — 공백만 지우고 같아지는 경우만 본다.
export function findSpacingDuplicate(cards: Card[], newText: string): Card | null {
  const normalize = (s: string) => s.replace(/\s+/g, "");
  const normalizedNew = normalize(newText);
  if (!normalizedNew) return null;
  return cards.find((card) => card.text !== newText && normalize(card.text) === normalizedNew) ?? null;
}
