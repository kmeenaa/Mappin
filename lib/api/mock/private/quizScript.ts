import type { AIState, Round } from "@/lib/types";

// 회차별로 AI 학생이 몇 번 문항에서 어떻게 틀리는지 미리 정해 둔다 (가짜 데이터, docs/screens.md 8-4).
// 화면 컴포넌트는 이 파일을 import하지 않는다.

export type ScriptedItem = {
  state: AIState; // correct, confused, wrong, unknown, forgotten
  retrySucceedsAtTry: 1 | 2 | null;
};

// 0회차(기본 문제): 3문항. 가운데 하나가 틀림(wrong).
const ROUND_0: ScriptedItem[] = [
  { state: "correct", retrySucceedsAtTry: null },
  { state: "wrong", retrySucceedsAtTry: 1 },
  { state: "correct", retrySucceedsAtTry: null },
];

// 1회차: 5문항. 1문항은 틀림(wrong), 1문항은 답은 맞지만 이유를 몰라 헷갈림(confused, 채점은 O).
const ROUND_1: ScriptedItem[] = [
  { state: "wrong", retrySucceedsAtTry: 1 },
  { state: "confused", retrySucceedsAtTry: 1 },
  { state: "correct", retrySucceedsAtTry: null },
  { state: "correct", retrySucceedsAtTry: null },
  { state: "correct", retrySucceedsAtTry: null },
];

// 2회차: 1문항 forgotten.
const ROUND_2: ScriptedItem[] = [
  { state: "correct", retrySucceedsAtTry: null },
  { state: "correct", retrySucceedsAtTry: null },
  { state: "forgotten", retrySucceedsAtTry: 1 },
  { state: "correct", retrySucceedsAtTry: null },
  { state: "correct", retrySucceedsAtTry: null },
];

// 3회차: 모두 맞음.
const ROUND_3: ScriptedItem[] = [
  { state: "correct", retrySucceedsAtTry: null },
  { state: "correct", retrySucceedsAtTry: null },
  { state: "correct", retrySucceedsAtTry: null },
  { state: "correct", retrySucceedsAtTry: null },
  { state: "correct", retrySucceedsAtTry: null },
];

export function getScriptForRound(round: Round): ScriptedItem[] {
  if (round === 0) return ROUND_0;
  if (round === 1) return ROUND_1;
  if (round === 2) return ROUND_2;
  return ROUND_3;
}

export function isCorrectAtTry(item: ScriptedItem, tryNo: 0 | 1 | 2): boolean {
  if (item.state === "correct") return true;
  if (tryNo === 0) return false;
  return item.retrySucceedsAtTry !== null && tryNo >= item.retrySucceedsAtTry;
}
