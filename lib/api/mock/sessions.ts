import type { Board, BoardCoverage, BoardSaveResult, LessonStep, Session, Utterance } from "@/lib/types";
import { readJson, removeJson, writeJson } from "@/lib/api/mock/storage";

function sessionKey(id: string) { return `mappin:session:${id}`; }
const SESSION_INDEX_KEY = "mappin:sessionIds";
const BOARD_VERSION_KEY = (id: string) => `mappin:session:${id}:boardVersion`;

function readIndex(): string[] { return readJson<string[]>(SESSION_INDEX_KEY) ?? []; }

export function mockCreateSession(input: { childId: string; lessonId: string }): Session {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const session: Session = {
    id,
    childId: input.childId,
    lessonId: input.lessonId,
    step: "keywords",
    board: { cards: [], boxes: [], lines: [] },
    coverage: null,
    utterances: [],
    stepTimes: [{ step: "keywords", startedAt: now, endedAt: null }],
    finishedAt: null,
  };
  writeJson(sessionKey(id), session);
  writeJson(SESSION_INDEX_KEY, [...readIndex(), id]);
  return session;
}

export function mockGetSessionsForChild(childId: string): Session[] {
  return readIndex()
    .map((id) => readJson<Session>(sessionKey(id)))
    .filter((s): s is Session => s !== null && s.childId === childId);
}

export function mockGetSession(id: string): Session {
  const session = readJson<Session>(sessionKey(id));
  if (!session) throw new Error(`알 수 없는 수업 id: ${id}`);
  return session;
}

function computeCoverage(board: Board): BoardCoverage {
  const names = new Set<string>();
  const countedIds: string[] = [];
  for (const card of board.cards) {
    if (card.text.trim() && card.text.trim().split(/\s+/).length <= 3) {
      names.add(card.text.trim());
      countedIds.push(card.id);
    }
  }
  for (const box of board.boxes) {
    if (box.name.trim()) {
      names.add(box.name.trim());
      countedIds.push(box.id);
    }
  }
  const filled = names.size;
  const total = 19;
  const needed = Math.floor(total * 0.9);
  const left = Math.max(0, needed - filled);
  return { filled, total, needed, left, passed: left === 0, countedIds };
}

export function mockSaveBoard(sessionId: string, board: Board): BoardSaveResult {
  const session = mockGetSession(sessionId);
  const versionKey = BOARD_VERSION_KEY(sessionId);
  const prevVersion = readJson<number>(versionKey) ?? 0;
  const version = prevVersion + 1;
  writeJson(versionKey, version);

  const coverage = computeCoverage(board);
  const updated: Session = { ...session, board, coverage };
  writeJson(sessionKey(sessionId), updated);

  return { version, changed: true, coverage };
}

export function mockSetSessionStep(sessionId: string, step: LessonStep): Session {
  const session = mockGetSession(sessionId);
  const now = new Date().toISOString();
  const stepTimes = session.stepTimes.map((st) =>
    st.endedAt === null ? { ...st, endedAt: now } : st,
  );
  stepTimes.push({ step, startedAt: now, endedAt: null });
  const updated: Session = { ...session, step, stepTimes };
  writeJson(sessionKey(sessionId), updated);
  return updated;
}

// 같은 id의 말이 이미 있으면 새로 더하지 않고 그 말을 고친다 (아이가 말한 내용을 고쳐 쓸 때).
export function mockAddUtterance(sessionId: string, utterance: Utterance): Session {
  const session = mockGetSession(sessionId);
  const exists = session.utterances.some((u) => u.id === utterance.id);
  const utterances = exists
    ? session.utterances.map((u) => (u.id === utterance.id ? utterance : u))
    : [...session.utterances, utterance];
  const updated: Session = { ...session, utterances };
  writeJson(sessionKey(sessionId), updated);
  return updated;
}

export function mockFinishSession(sessionId: string): Session {
  const session = mockGetSession(sessionId);
  if (session.finishedAt) return session;
  const now = new Date().toISOString();
  const stepTimes = session.stepTimes.map((st) =>
    st.endedAt === null ? { ...st, endedAt: now } : st,
  );
  const updated: Session = { ...session, finishedAt: now, stepTimes };
  writeJson(sessionKey(sessionId), updated);
  return updated;
}

export function mockDeleteSessionsForChild(childId: string): void {
  const ids = readIndex();
  const keep: string[] = [];
  for (const id of ids) {
    const session = readJson<Session>(sessionKey(id));
    if (session && session.childId === childId) {
      removeJson(sessionKey(id));
    } else {
      keep.push(id);
    }
  }
  writeJson(SESSION_INDEX_KEY, keep);
}
