import { describe, expect, it } from "vitest";
import {
  mockAddUtterance,
  mockCreateSession,
  mockFinishSession,
  mockGetSession,
  mockSaveBoard,
  mockSetSessionStep,
} from "@/lib/api/mock/sessions";
import type { Utterance } from "@/lib/types";

describe("mock sessions", () => {
  it("creates a session that starts at the keywords step with an empty board", () => {
    const session = mockCreateSession({ childId: "child-1", lessonId: "lesson-1" });
    expect(session.step).toBe("keywords");
    expect(session.board.cards).toHaveLength(0);
  });

  it("round-trips through storage so a refresh keeps the session", () => {
    const created = mockCreateSession({ childId: "child-1", lessonId: "lesson-1" });
    const loaded = mockGetSession(created.id);
    expect(loaded).toEqual(created);
  });

  it("throws for an unknown session id", () => {
    expect(() => mockGetSession("no-such-session")).toThrow();
  });

  it("saveBoard returns BoardSaveResult with coverage", () => {
    const session = mockCreateSession({ childId: "child-1", lessonId: "lesson-1" });
    const result = mockSaveBoard(session.id, {
      ...session.board,
      cards: [{ id: "c1", text: "뿌리", memo: null, x: 0, y: 0 }],
    });
    expect(result).toHaveProperty("version");
    expect(result).toHaveProperty("changed");
    expect(result).toHaveProperty("coverage");
    expect(result.coverage).toHaveProperty("filled");
    expect(result.coverage).toHaveProperty("total");
    expect(result.coverage).toHaveProperty("passed");
    expect(mockGetSession(session.id).board.cards).toHaveLength(1);
  });

  it("setSessionStep closes the previous step and opens the new one", () => {
    const session = mockCreateSession({ childId: "child-1", lessonId: "lesson-1" });
    const updated = mockSetSessionStep(session.id, "board");
    expect(updated.step).toBe("board");
    expect(updated.stepTimes.at(-2)?.endedAt).not.toBeNull();
    expect(updated.stepTimes.at(-1)).toMatchObject({ step: "board", endedAt: null });
  });

  it("adds a confirmed utterance", () => {
    const session = mockCreateSession({ childId: "child-1", lessonId: "lesson-1" });
    const utterance: Utterance = {
      id: "u1",
      kind: "explain",
      input: "voice",
      rawText: "뿌리가 물을 흡수해요",
      correctedText: "뿌리가 물을 흡수해요",
      confirmedText: "뿌리가 물을 흡수해요",
      createdAt: new Date().toISOString(),
    };
    const updated = mockAddUtterance(session.id, utterance);
    expect(updated.utterances).toHaveLength(1);
    expect(mockGetSession(session.id).utterances).toHaveLength(1);
  });

  it("replaces an utterance with the same id instead of adding a second one", () => {
    const session = mockCreateSession({ childId: "child-1", lessonId: "lesson-1" });
    const base: Utterance = {
      id: "u1",
      kind: "explain",
      input: "voice",
      rawText: "자근창자",
      correctedText: "작은창자",
      confirmedText: "작은창자",
      createdAt: new Date().toISOString(),
    };
    mockAddUtterance(session.id, base);
    const updated = mockAddUtterance(session.id, { ...base, confirmedText: "작은창자에서 영양분을 흡수해요" });
    expect(updated.utterances).toHaveLength(1);
    expect(mockGetSession(session.id).utterances[0].confirmedText).toBe("작은창자에서 영양분을 흡수해요");
  });

  it("finishSession marks finishedAt once and is idempotent on repeat calls", () => {
    const session = mockCreateSession({ childId: "child-1", lessonId: "lesson-1" });
    const first = mockFinishSession(session.id);
    expect(first.finishedAt).not.toBeNull();
    const second = mockFinishSession(session.id);
    expect(second.finishedAt).toBe(first.finishedAt);
  });
});
