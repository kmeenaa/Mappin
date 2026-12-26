import { describe, expect, it } from "vitest";
import { computeKeywordCoverage } from "@/lib/api/mock/coreKeywords";
import type { Board, Card } from "@/lib/types";

const card = (id: string, text: string, placed = true): Card => ({ id, text, memo: null, x: 0, y: 0, placed });
const board = (...cards: Card[]): Board => ({ cards, boxes: [], lines: [] });

describe("computeKeywordCoverage", () => {
  it("배설 수업은 핵심 단어 11개 중 9개(90% 내림)가 필요하다", () => {
    const result = computeKeywordCoverage("lesson-2-5", board());
    expect(result.total).toBe(11);
    expect(result.needed).toBe(9);
    expect(result.passed).toBe(false);
  });

  it("다른 표현과 조사, 띄어쓰기를 같은 낱말로 센다", () => {
    const result = computeKeywordCoverage("lesson-2-5", board(card("a", "신장"), card("b", "소변은"), card("c", "오줌 보"), card("d", "오줌통")));
    // 신장=콩팥, 소변=오줌, "오줌 보"(띄어쓰기)=방광. "오줌통"은 핵심 단어가 아니다
    expect(result.filled).toBe(3);
  });

  it("긴 핵심 단어 안의 짧은 단어는 따로 세지 않는다", () => {
    const result = computeKeywordCoverage("lesson-2-5", board(card("a", "배설기관")));
    expect(result.filled).toBe(1);
  });

  it("같은 핵심 단어를 여러 번 써도 한 번만 센다", () => {
    const result = computeKeywordCoverage("lesson-2-5", board(card("a", "콩팥"), card("b", "신장")));
    expect(result.filled).toBe(1);
  });

  it("칠판에 놓지 않은 카드도 센다", () => {
    const result = computeKeywordCoverage("lesson-2-5", board(card("a", "콩팥", false)));
    expect(result.filled).toBe(1);
  });

  it("필요한 개수를 채우면 통과한다", () => {
    const words = ["배설", "배설기관", "노폐물", "콩팥", "오줌", "오줌관", "방광", "혈액", "혈관"];
    const result = computeKeywordCoverage("lesson-2-5", board(...words.map((w, i) => card(`c${i}`, w, false))));
    expect(result.filled).toBe(9);
    expect(result.passed).toBe(true);
  });

  it("핵심 단어가 없는 수업은 막지 않는다", () => {
    const result = computeKeywordCoverage("lesson-unknown", board());
    expect(result.total).toBe(0);
    expect(result.passed).toBe(true);
  });
});
