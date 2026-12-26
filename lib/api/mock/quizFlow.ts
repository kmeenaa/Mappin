import type { Board, BoardSaveResult, Hint, Quiz, QuizItem, QuizResult, Utterance } from "@/lib/types";
import { mockGetQuiz, mockSaveQuiz } from "@/lib/api/mock/quizzes";
import { mockGetSession } from "@/lib/api/mock/sessions";
import { mockAdvanceDays, mockToday, toIsoDate } from "@/lib/api/mock/clock";
import { getQuizItemBank } from "@/lib/api/mock/private/quizItemBank";
import { getScriptForRound, isCorrectAtTry } from "@/lib/api/mock/private/quizScript";

// D2: 시험 시작. items는 이미 생성 시 채워져 있으므로 status만 바꾼다.
export function mockStartQuiz(quizId: string): Quiz {
  const quiz = mockGetQuiz(quizId);
  if (quiz.status === "in_progress" || quiz.status === "done") return quiz;
  return mockSaveQuiz({ ...quiz, status: "in_progress" });
}

// 힌트 요청 (POST /quiz-items/{id}/hints). step: 1=판서 다시 보기, 2=개념 설명.
export function mockRequestHint(itemId: string, step: 1 | 2): { hint: Hint & { hintsLeft: number }; quiz: Quiz } {
  const { quiz, itemIndex } = findItemInAllQuizzes(itemId);
  const item = quiz.items[itemIndex];

  if (!item.canHint) throw new Error("힌트는 AI 학생이 맞히지 못한 문항을 다시 설명할 때 볼 수 있어요.");
  if (step === 2 && !item.hints.some((h) => h.step === 1)) throw new Error("먼저 1단계 힌트(판서 다시 보기)를 봐 주세요.");
  if (step === 2 && item.hintSteps < 2) throw new Error("이 문항은 개념 설명이 아직 준비되지 않았어요.");
  if (item.hints.some((h) => h.step === step)) {
    const existing = item.hints.find((h) => h.step === step)!;
    return { hint: { ...existing, hintsLeft: item.hintSteps - item.hints.length }, quiz };
  }

  const board = mockGetSession(quiz.sessionId).board;
  const text = step === 1
    ? (board.lines.find((l) => l.label)?.label ? `"${board.lines.find((l) => l.label)!.label}" 선을 다시 볼까요?` : "판서를 다시 살펴볼까요?")
    : "이 개념을 다시 한번 생각해 볼까요?";

  const hint: Hint = { step, text };
  const newHints = [...item.hints, hint];
  const canHintAfter = newHints.length < item.hintSteps;
  const updatedItem: QuizItem = { ...item, hints: newHints, canHint: canHintAfter };
  const items = quiz.items.map((it, i) => (i === itemIndex ? updatedItem : it));
  const updatedQuiz = mockSaveQuiz({ ...quiz, items });
  return { hint: { ...hint, hintsLeft: item.hintSteps - newHints.length }, quiz: updatedQuiz };
}

// 다시 설명 (POST /quiz-items/{id}/re-explain).
export function mockReExplainQuizItem(itemId: string, _utterance: Utterance): { item: QuizItem; quiz: Quiz } {
  const { quiz, itemIndex } = findItemInAllQuizzes(itemId);
  const item = quiz.items[itemIndex];

  if (!item.result?.canReExplain) throw new Error("다시 설명할 수 없는 문항이에요.");

  const nextAttempt = item.attemptNo + 1;
  const bank = getQuizItemBank(quiz.lessonId);
  const content = bank[itemIndex % bank.length];
  const script = getScriptForRound(quiz.roundNo as 0 | 1 | 2 | 3);
  const s = script[itemIndex % script.length];

  const tryNo = Math.min(nextAttempt, 2) as 0 | 1 | 2;
  const correct = isCorrectAtTry(s, tryNo);
  const rightAnswer = correct || s.state === "confused"; // 헷갈림은 다시 설명해도 답은 맞고 이유만 모름
  const newAiAnswer = rightAnswer ? content.correctAnswer : (content.correctAnswer === "1" ? "2" : "1");

  // 다시 설명하면 새 풀이도 바로 채점된다(기본 문제도 쪽지시험과 같음).
  const newResult: QuizResult = {
    attemptNo: nextAttempt,
    aiCorrect: rightAnswer,
    state: correct ? "correct" : s.state,
    evidence: [{ kind: "relation", source: "speech", text: "다시 생각해 봤어요" }],
    aiLine: null,
    canReExplain: !correct && nextAttempt < 2,
    reExplainsLeft: Math.max(0, 2 - nextAttempt),
    correctAnswer: rightAnswer ? content.correctAnswer : null,
    answerReason: null,
  };

  const updatedItem: QuizItem = {
    ...item,
    attemptNo: nextAttempt,
    aiAnswer: newAiAnswer,
    aiReason: "다시 생각해 봤어요.",
    result: newResult,
    canHint: !correct,
  };

  const items = quiz.items.map((it, i) => (i === itemIndex ? updatedItem : it));
  const updatedQuiz = mockSaveQuiz({ ...quiz, items });
  return { item: updatedItem, quiz: updatedQuiz };
}

// D4 "판서 고치기": 쪽지시험 전용 판서 사본 저장.
export function mockEditQuizBoard(_quizId: string, _board: Board): BoardSaveResult {
  return {
    version: 1,
    changed: true,
    coverage: { filled: 0, total: 0, needed: 0, left: 0, passed: true, countedIds: [] },
  };
}

// D5: 시험 끝. 기본 문제도 쪽지시험처럼 언제든 끝낼 수 있다(문항은 시작할 때 이미 채점됨).
export function mockFinishQuiz(quizId: string): Quiz & { nextQuiz?: Quiz } {
  const quiz = mockGetQuiz(quizId);
  if (quiz.status === "done") return quiz;

  return mockSaveQuiz({ ...quiz, status: "done" });
}

// D1 "건너뛰기".
export function mockSkipQuiz(quizId: string): Quiz {
  const quiz = mockGetQuiz(quizId);
  return mockSaveQuiz({ ...quiz, status: "done" });
}

// D1 "다음에 풀기".
export function mockPostponeQuiz(quizId: string): Quiz {
  const quiz = mockGetQuiz(quizId);
  const base = quiz.dueDate > mockToday() ? quiz.dueDate : mockToday();
  const nextDue = new Date(`${base}T00:00:00`);
  nextDue.setDate(nextDue.getDate() + 1);
  return mockSaveQuiz({ ...quiz, dueDate: toIsoDate(nextDue) });
}

// 되묻기 답 저장.
export function mockSaveFollowup(quizId: string, _utterance: Utterance): void {
  const quiz = mockGetQuiz(quizId);
  mockSaveQuiz({ ...quiz, followup: "answered" });
}

// T1 전용: 날짜를 건너뛴다.
export function mockDevSkipDays(days: number): void {
  mockAdvanceDays(days);
}

// --- 헬퍼 ---

function findItemInAllQuizzes(itemId: string): { quiz: Quiz; itemIndex: number } {
  // mock에서는 localStorage의 모든 quiz를 순회해서 찾는다
  const allKeys = Object.keys(typeof window !== "undefined" ? localStorage : {});
  for (const key of allKeys) {
    if (!key.startsWith("mappin:quiz:")) continue;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const quiz = JSON.parse(raw) as Quiz;
      const idx = quiz.items?.findIndex((it) => it.itemId === itemId);
      if (idx !== undefined && idx >= 0) return { quiz, itemIndex: idx };
    } catch { /* skip */ }
  }
  throw new Error(`문항을 찾을 수 없어요: ${itemId}`);
}
