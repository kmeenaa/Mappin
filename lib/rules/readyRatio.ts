import type { BoardCoverage } from "@/lib/types";

const LANTERN_LINE = 0.8; // 등불 선(바의 80%)

/**
 * 수업 준비 바의 채움 비율(0~1). docs/screens.md C1.
 * 필요한 개수에 못 미치면 `filled ÷ needed × 80%`, 넘으면 `80% + (filled − needed) ÷ (total − needed) × 20%`.
 * 퍼센트와 개수는 화면에 쓰지 않고 너비만 바꾼다.
 */
export function readyRatio(coverage: BoardCoverage | null): number {
  if (!coverage) return 0;
  const { filled, total, needed } = coverage;
  if (filled < needed) return (filled / needed) * LANTERN_LINE;
  if (total <= needed) return 1;
  return Math.min(1, LANTERN_LINE + ((filled - needed) / (total - needed)) * (1 - LANTERN_LINE));
}
