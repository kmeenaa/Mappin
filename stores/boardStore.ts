import { freePosition, separateForLink } from "@/lib/rules/cardLayout";
import { create } from "zustand";
import { api } from "@/lib/api";
import { boxesAfterCardDrop } from "@/lib/rules/boxGeometry";
import { getBoardHelpLine, getBoardHelpState } from "@/lib/rules/boardHelp";
import type { Board, BoardCoverage, Card, LessonStep, LineDirection, Session } from "@/lib/types";

export type BoardMode = "move" | "group" | "link" | "erase";
export type SaveStatus = "idle" | "saving" | "saved" | "error";

const MAX_UNDO = 80; // 되돌리기는 80번까지 기억한다 (docs/screens.md C2).
const SAVE_DEBOUNCE_MS = 1000; // 마지막 동작 1초 뒤 저장한다 (8-3).
const NOTE_SAVE_DEBOUNCE_MS = 0; // 노트 카드는 쓰는 즉시 저장한다. 조건을 채우면 수업 준비 바가 바로 오르게 한다 (C1).

function emptyBoard(): Board {
  return { cards: [], boxes: [], lines: [] };
}

function cloneBoard(board: Board): Card[] {
  return board.cards.map((card) => ({ ...card }));
}

// 되돌리기, 다시 하기에 쓰는 판서. 그 동작이 카드를 아예 지운 것이면 지운 카드도 적어 둔다.
type HistoryEntry = { board: Board; deletedCardId?: string };

// 되돌리기나 다시 하기로 칠판이 바뀔 때의 서랍. 칠판에서 빠진 카드는 서랍으로 돌아가고, 칠판에 다시 놓인 카드는 서랍에서 빠진다.
function drawerAfterChange(drawer: Card[], from: Board, to: Board, deletedCardId?: string): Card[] {
  const onBoard = new Set(to.cards.map((card) => card.id));
  const left = from.cards.filter((card) => !onBoard.has(card.id) && card.id !== deletedCardId);
  return [...drawer.filter((card) => !onBoard.has(card.id)), ...left.map((card) => ({ ...card, x: 0, y: 0 }))];
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

type BoardStoreState = {
  sessionId: string | null;
  step: LessonStep;
  board: Board;
  // 칠판에 아직 놓지 않은 카드. API로 보내는 Board에는 들어가지 않는다 (docs/screens.md 8-1, C2 "옆").
  unplacedCards: Card[];
  mode: BoardMode;
  groupSelection: string[];
  linkFrom: string | null;
  past: HistoryEntry[];
  future: HistoryEntry[];
  saveStatus: SaveStatus;
  guideState: ReturnType<typeof getBoardHelpState> | null;
  coverage: BoardCoverage | null;
  guideLevel: 1 | 2 | 3;

  hydrate: (session: Session) => void;
  addCard: (text: string) => void;
  updateCardText: (cardId: string, text: string) => void;
  setCardMemo: (cardId: string, memo: string) => void;
  deleteCard: (cardId: string) => void;
  removeFromBoard: (cardId: string) => void;
  placeCard: (cardId: string, x: number, y: number) => void;
  moveCard: (cardId: string, x: number, y: number) => void;
  setMode: (mode: BoardMode) => void;
  setGroupSelection: (cardIds: string[]) => void;
  createBox: (name: string) => void;
  renameBox: (boxId: string, name: string) => void;
  deleteBox: (boxId: string) => void;
  startOrCompleteLink: (cardId: string) => { kind: "started" | "needsLabel" | "cancelled" | "duplicate"; lineId?: string };
  setLinkLabel: (lineId: string, label: string, direction?: LineDirection) => void;
  deleteLink: (lineId: string) => void;
  undo: () => void;
  redo: () => void;
  pressGuide: () => string;
  /** 판서를 저장하고 단계를 바꾼다. 저장하지 못했으면 고친 판서가 사라지지 않게 그대로 있고 false를 준다 */
  goToStep: (step: LessonStep) => Promise<boolean>;
  /** 저장이 실패했을 때 다시 보낸다 */
  retrySave: () => Promise<void>;
};

type StoreSetter = (partial: Partial<BoardStoreState>) => void;

// 서버로 보내는 판서. 칠판에 놓지 않은 노트와 서랍의 카드도 `placed: false`로 함께 보낸다 (수업 준비 바가 센다).
function toPayload(board: Board, unplacedCards: Card[]): Board {
  return {
    ...board,
    cards: [
      ...board.cards.map((card) => ({ ...card, placed: true })),
      ...unplacedCards.map((card) => ({ ...card, placed: false })),
    ],
  };
}

// 저장 요청이 겹칠 때 늦게 도착한 옛 응답이 바를 도로 내리지 않도록, 가장 최근에 보낸 요청의 응답만 쓴다.
let saveSeq = 0;

function scheduleSave(sessionId: string | null, read: () => Board, set: StoreSetter, delay = SAVE_DEBOUNCE_MS) {
  if (!sessionId) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const seq = ++saveSeq;
    set({ saveStatus: "saving" });
    try {
      const result = await api.saveBoard(sessionId, read());
      if (seq === saveSeq) set({ coverage: result.coverage, saveStatus: "saved" });
    } catch {
      if (seq === saveSeq) set({ saveStatus: "error" });
    }
  }, delay);
}

async function saveNow(sessionId: string | null, read: () => Board, set: StoreSetter) {
  if (!sessionId) return;
  if (saveTimer) clearTimeout(saveTimer);
  const seq = ++saveSeq;
  set({ saveStatus: "saving" });
  try {
    const result = await api.saveBoard(sessionId, read());
    if (seq === saveSeq) set({ coverage: result.coverage, saveStatus: "saved" });
  } catch {
    if (seq === saveSeq) set({ saveStatus: "error" });
  }
}

export const useBoardStore = create<BoardStoreState>((set, get) => {
  // 저장하는 순간의 판서와 노트 카드를 읽는다
  const payload = () => toPayload(get().board, get().unplacedCards);

  function pushHistoryAndSet(nextBoard: Board, deletedCardId?: string) {
    const { past, board, sessionId } = get();
    const nextPast = [...past, { board: { ...board, cards: cloneBoard(board) }, deletedCardId }].slice(-MAX_UNDO);
    set({ board: nextBoard, past: nextPast, future: [] });
    scheduleSave(sessionId, payload, set);
  }

  // 노트나 서랍에 있는 카드를 바꿨을 때. 입력이 1.5초 멈추면 저장한다.
  function saveNoteCards() {
    scheduleSave(get().sessionId, payload, set, NOTE_SAVE_DEBOUNCE_MS);
  }

  return {
    sessionId: null,
    step: "keywords",
    board: emptyBoard(),
    unplacedCards: [],
    mode: "move",
    groupSelection: [],
    linkFrom: null,
    past: [],
    future: [],
    saveStatus: "idle",
    coverage: null,
    guideState: null,
    guideLevel: 1,

    hydrate(session) {
      // 같은 수업을 다시 불러올 때는 아직 판서에 놓지 않은 카드를 지우지 않는다(노트에서 쓴 카드가 판서로 이어져야 한다).
      // 서버가 돌려준 카드 중 `placed: false`는 노트와 서랍의 카드라서 칠판에서 떼어 둔다.
      const fromServer = session.board.cards.filter((card) => card.placed === false);
      const keepUnplaced = get().sessionId === session.id ? get().unplacedCards : fromServer;
      set({
        sessionId: session.id,
        step: session.step,
        board: { ...session.board, cards: session.board.cards.filter((card) => card.placed !== false) },
        coverage: session.coverage ?? null,
        unplacedCards: keepUnplaced,
        mode: "move",
        groupSelection: [],
        linkFrom: null,
        past: [],
        future: [],
        saveStatus: "idle",
        guideState: null,
        guideLevel: 1,
      });
    },

    addCard(text) {
      const trimmed = text.trim();
      if (!trimmed) return;
      const card: Card = { id: crypto.randomUUID(), text: trimmed, memo: null, x: 0, y: 0 };
      set((state) => ({ unplacedCards: [...state.unplacedCards, card] }));
      saveNoteCards();
    },

    updateCardText(cardId, text) {
      const trimmed = text.trim();
      if (!trimmed) return;
      const { board, unplacedCards } = get();
      if (unplacedCards.some((card) => card.id === cardId)) {
        set({ unplacedCards: unplacedCards.map((card) => (card.id === cardId ? { ...card, text: trimmed } : card)) });
        saveNoteCards();
        return;
      }
      pushHistoryAndSet({
        ...board,
        cards: board.cards.map((card) => (card.id === cardId ? { ...card, text: trimmed } : card)),
      });
    },

    setCardMemo(cardId, memo) {
      const { board, unplacedCards } = get();
      if (unplacedCards.some((card) => card.id === cardId)) {
        set({ unplacedCards: unplacedCards.map((card) => (card.id === cardId ? { ...card, memo } : card)) });
        saveNoteCards();
        return;
      }
      pushHistoryAndSet({
        ...board,
        cards: board.cards.map((card) => (card.id === cardId ? { ...card, memo } : card)),
      });
    },

    deleteCard(cardId) {
      const { board, unplacedCards } = get();
      if (unplacedCards.some((card) => card.id === cardId)) {
        set({ unplacedCards: unplacedCards.filter((card) => card.id !== cardId) });
        saveNoteCards();
        return;
      }
      pushHistoryAndSet(
        {
          ...board,
          cards: board.cards.filter((card) => card.id !== cardId),
          boxes: board.boxes.map((box) => ({ ...box, cardIds: box.cardIds.filter((id) => id !== cardId) })),
          lines: board.lines.filter((line) => line.from !== cardId && line.to !== cardId),
        },
        cardId,
      );
    },

    removeFromBoard(cardId) {
      const { board, unplacedCards } = get();
      const card = board.cards.find((c) => c.id === cardId);
      if (!card) return;
      pushHistoryAndSet({
        ...board,
        cards: board.cards.filter((c) => c.id !== cardId),
        boxes: board.boxes.map((box) => ({ ...box, cardIds: box.cardIds.filter((id) => id !== cardId) })),
        lines: board.lines.filter((line) => line.from !== cardId && line.to !== cardId),
      });
      set({ unplacedCards: [...unplacedCards, { ...card, x: 0, y: 0 }] });
    },

    placeCard(cardId, x, y) {
      const { board, unplacedCards } = get();
      const card = unplacedCards.find((c) => c.id === cardId);
      if (!card) return;
      set({ unplacedCards: unplacedCards.filter((c) => c.id !== cardId) });
      // 다른 카드와 완전히 겹치지 않게(5px 이상) 가장 가까운 빈 자리에 놓는다
      const spot = freePosition(board.cards, null, x, y);
      pushHistoryAndSet({ ...board, cards: [...board.cards, { ...card, x: spot.x, y: spot.y }] });
    },

    moveCard(cardId, dropX, dropY) {
      const { board } = get();
      const { x, y } = freePosition(board.cards, cardId, dropX, dropY);
      const moved = { ...board, cards: board.cards.map((card) => (card.id === cardId ? { ...card, x, y } : card)) };
      // 묶은 상자 안에 가져다 놓으면 그 상자에 함께 묶이고, 상자 밖으로 끌어내면 빠진다
      pushHistoryAndSet({ ...moved, boxes: boxesAfterCardDrop(board, cardId, x, y) });
    },

    setMode(mode) {
      set({ mode, groupSelection: [], linkFrom: null });
    },

    // 하나씩 누르지 않고, 캔버스 위에서 올가미로 끌어 한 번에 고른다 (docs/screens.md C2 "묶기").
    setGroupSelection(cardIds) {
      set({ groupSelection: cardIds });
    },

    // 카드 둘레에 동그라미를 치거나 하나씩 눌러 상자를 만든다 (docs/screens.md B3, C2).
    createBox(name) {
      const trimmed = name.trim().slice(0, 14);
      const { board, groupSelection } = get();
      if (!trimmed || groupSelection.length === 0) return;
      // 이미 묶인 카드를 하나라도 고르면 그 상자 전체를 함께 묶는다. 그래서 새 상자는 기존 상자를 품은 더 큰 상자가 된다.
      const memberIds = new Set(groupSelection);
      for (const box of board.boxes) {
        if (box.cardIds.some((id) => memberIds.has(id))) box.cardIds.forEach((id) => memberIds.add(id));
      }
      const cardIds = [...memberIds];
      // 똑같은 카드 묶음이 이미 있으면 새로 만들지 않는다.
      if (board.boxes.some((box) => box.cardIds.length === cardIds.length && box.cardIds.every((id) => memberIds.has(id)))) {
        set({ groupSelection: [], mode: "move" });
        return;
      }
      const boxId = crypto.randomUUID();
      const selected = board.cards.filter((card) => memberIds.has(card.id));
      const x = Math.min(...selected.map((c) => c.x)) - 20;
      const y = Math.min(...selected.map((c) => c.y)) - 20;
      const maxX = Math.max(...selected.map((c) => c.x)) + 140;
      const maxY = Math.max(...selected.map((c) => c.y)) + 80;
      pushHistoryAndSet({
        ...board,
        boxes: [...board.boxes, { id: boxId, name: trimmed, cardIds, x, y, w: maxX - x, h: maxY - y }],
      });
      set({ groupSelection: [], mode: "move" });
    },

    renameBox(boxId, name) {
      const trimmed = name.trim().slice(0, 14);
      if (!trimmed) return;
      const { board } = get();
      pushHistoryAndSet({ ...board, boxes: board.boxes.map((box) => (box.id === boxId ? { ...box, name: trimmed } : box)) });
    },

    // 상자만 지운다. 안에 있던 카드는 칠판에 그대로 남는다.
    deleteBox(boxId) {
      const { board } = get();
      pushHistoryAndSet({ ...board, boxes: board.boxes.filter((box) => box.id !== boxId) });
    },

    // 카드 두 개를 차례로 누르면 선이 생긴다 (docs/screens.md B4, C2).
    startOrCompleteLink(cardId) {
      const { linkFrom, board } = get();
      if (!linkFrom) {
        set({ linkFrom: cardId });
        return { kind: "started" };
      }
      if (linkFrom === cardId) {
        set({ linkFrom: null });
        return { kind: "cancelled" };
      }
      // 같은 두 카드(방향이 반대여도)는 한 번만 이을 수 있다.
      const existing = board.lines.find(
        (line) => (line.from === linkFrom && line.to === cardId) || (line.from === cardId && line.to === linkFrom),
      );
      if (existing) {
        set({ linkFrom: null });
        return { kind: "duplicate", lineId: existing.id };
      }
      const lineId = crypto.randomUUID();
      // 이은 두 카드가 가까우면 선 위의 말이 보이도록 뒤에 고른 카드를 100px 넘게 떨어뜨려 자동으로 정렬한다
      const apart = separateForLink(board.cards, linkFrom, cardId);
      pushHistoryAndSet({
        ...board,
        cards: apart ? board.cards.map((card) => (card.id === cardId ? { ...card, x: apart.x, y: apart.y } : card)) : board.cards,
        lines: [...board.lines, { id: lineId, from: linkFrom, to: cardId, label: null, direction: "forward" }],
      });
      set({ linkFrom: null });
      return { kind: "needsLabel", lineId };
    },

    setLinkLabel(lineId, label, direction) {
      // 비워 두면 말 없이 화살표만 이어진다.
      const trimmed = label.trim().slice(0, 15);
      const { board } = get();
      pushHistoryAndSet({
        ...board,
        lines: board.lines.map((line) => (line.id === lineId ? { ...line, label: trimmed || null, ...(direction ? { direction } : {}) } : line)),
      });
    },

    deleteLink(lineId) {
      const { board } = get();
      pushHistoryAndSet({ ...board, lines: board.lines.filter((line) => line.id !== lineId) });
    },

    undo() {
      const { past, future, board, unplacedCards, sessionId } = get();
      if (past.length === 0) return;
      const { board: previous, deletedCardId } = past[past.length - 1];
      set({
        board: previous,
        unplacedCards: drawerAfterChange(unplacedCards, board, previous),
        past: past.slice(0, -1),
        future: [...future, { board: { ...board, cards: cloneBoard(board) }, deletedCardId }],
      });
      scheduleSave(sessionId, payload, set);
    },

    // 되돌린 것을 다시 한다. 새로 고치면 다시 할 것은 사라진다.
    redo() {
      const { past, future, board, unplacedCards, sessionId } = get();
      if (future.length === 0) return;
      const { board: next, deletedCardId } = future[future.length - 1];
      set({
        board: next,
        unplacedCards: drawerAfterChange(unplacedCards, board, next, deletedCardId),
        past: [...past, { board: { ...board, cards: cloneBoard(board) }, deletedCardId }],
        future: future.slice(0, -1),
      });
      scheduleSave(sessionId, payload, set);
    },

    // 아이가 교장선생님을 누를 때만 말한다. 같은 상황에서 다시 누르면 한 단계씩 구체적으로 바뀐다 (PRD 3-2, 3-9).
    pressGuide() {
      const { board, unplacedCards, guideState, guideLevel } = get();
      const state = getBoardHelpState(board);
      const nextLevel: 1 | 2 | 3 = state === guideState ? ((Math.min(guideLevel + 1, 3)) as 1 | 2 | 3) : 1;
      set({ guideState: state, guideLevel: nextLevel });
      return getBoardHelpLine(board, state, nextLevel, unplacedCards);
    },

    async goToStep(step) {
      const { sessionId } = get();
      if (!sessionId) return false;
      await saveNow(sessionId, payload, set);
      if (get().saveStatus === "error") return false;
      await api.setSessionStep(sessionId, step);
      set({ step });
      return true;
    },

    async retrySave() {
      await saveNow(get().sessionId, payload, set);
    },
  };
});
