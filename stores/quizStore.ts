import { create } from "zustand";
import { api } from "@/lib/api";
import type { Board, Hint, Quiz, QuizItem, Utterance } from "@/lib/types";

type QuizStoreState = {
  quiz: Quiz | null;
  hydrate: (quiz: Quiz) => void;
  start: () => Promise<void>;
  requestHint: (itemId: string, step: 1 | 2) => Promise<(Hint & { hintsLeft: number }) | null>;
  reExplainItem: (itemId: string, utterance: Utterance) => Promise<QuizItem | null>;
  saveBoard: (board: Board) => Promise<void>;
  saveFollowup: (utterance: Utterance) => Promise<void>;
  finish: () => Promise<void>;
  skip: () => Promise<void>;
  postpone: () => Promise<void>;
};

export const useQuizStore = create<QuizStoreState>((set, get) => ({
  quiz: null,

  hydrate(quiz) {
    set({ quiz });
  },

  async start() {
    const { quiz } = get();
    if (!quiz) return;
    set({ quiz: await api.startQuiz(quiz.id) });
  },

  async requestHint(itemId, step) {
    const { quiz } = get();
    if (!quiz) return null;
    const hint = await api.requestHint(itemId, step);
    const latest = get().quiz ?? quiz; // 기다리는 동안 다시 설명한 결과가 왔을 수 있다
    const items = latest.items.map((it) => {
      if (it.itemId !== itemId) return it;
      const newHints = [...it.hints, { step: hint.step, text: hint.text }];
      return { ...it, hints: newHints, canHint: hint.hintsLeft > 0 };
    });
    set({ quiz: { ...latest, items } });
    return hint;
  },

  async reExplainItem(itemId, utterance) {
    const { quiz } = get();
    if (!quiz) return null;
    const updatedItem = await api.reExplainQuizItem(itemId, utterance);
    const items = quiz.items.map((it) => (it.itemId === itemId ? updatedItem : it));
    set({ quiz: { ...quiz, items } });
    return updatedItem;
  },

  async saveBoard(board) {
    const { quiz } = get();
    if (!quiz) return;
    await api.saveQuizBoard(quiz.id, board);
  },

  async saveFollowup(utterance) {
    const { quiz } = get();
    if (!quiz) return;
    await api.saveFollowup(quiz.id, utterance);
  },

  async finish() {
    const { quiz } = get();
    if (!quiz) return;
    set({ quiz: await api.finishQuiz(quiz.id) });
  },

  async skip() {
    const { quiz } = get();
    if (!quiz) return;
    set({ quiz: await api.skipQuiz(quiz.id) });
  },

  async postpone() {
    const { quiz } = get();
    if (!quiz) return;
    set({ quiz: await api.postponeQuiz(quiz.id) });
  },
}));
