import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { useBoardStore } from "@/stores/boardStore";
import type { Session } from "@/lib/types";

function makeSession(): Session {
  return {
    id: "session-test",
    childId: "child-1",
    lessonId: "lesson-1",
    step: "keywords",
    board: { cards: [], boxes: [], lines: [] },
    coverage: null,
    utterances: [],
    stepTimes: [{ step: "keywords", startedAt: new Date().toISOString(), endedAt: null }],
    finishedAt: null,
  };
}

describe("useBoardStore", () => {
  beforeEach(() => {
    // sessionId를 비워 디바운스 저장(scheduleSave)이 실제 네트워크를 타지 않게 한다.
    useBoardStore.setState({
      sessionId: null,
      step: "keywords",
      board: { cards: [], boxes: [], lines: [] },
      unplacedCards: [],
      mode: "move",
      groupSelection: [],
      linkFrom: null,
      past: [],
      saveStatus: "idle",
      guideState: null,
      guideLevel: 1,
    });
  });

  it("hydrates from a session", () => {
    const session = makeSession();
    useBoardStore.getState().hydrate(session);
    expect(useBoardStore.getState().sessionId).toBe("session-test");
    expect(useBoardStore.getState().step).toBe("keywords");
  });

  it("adds a card that is not yet on the board", () => {
    useBoardStore.getState().hydrate(makeSession());
    useBoardStore.getState().addCard("뿌리");
    const { board, unplacedCards } = useBoardStore.getState();
    expect(board.cards).toHaveLength(0);
    expect(unplacedCards).toHaveLength(1);
    expect(unplacedCards[0]).toMatchObject({ text: "뿌리" });
  });

  it("ignores a blank card", () => {
    useBoardStore.getState().hydrate(makeSession());
    useBoardStore.getState().addCard("   ");
    expect(useBoardStore.getState().unplacedCards).toHaveLength(0);
  });

  it("places a card onto the board at a position", () => {
    useBoardStore.getState().hydrate(makeSession());
    useBoardStore.getState().addCard("뿌리");
    const cardId = useBoardStore.getState().unplacedCards[0].id;
    useBoardStore.getState().placeCard(cardId, 10, 20);
    const { board, unplacedCards } = useBoardStore.getState();
    expect(unplacedCards).toHaveLength(0);
    expect(board.cards[0]).toMatchObject({ x: 10, y: 20 });
  });

  it("undo restores the previous board", () => {
    useBoardStore.getState().hydrate(makeSession());
    useBoardStore.getState().addCard("뿌리");
    const cardId = useBoardStore.getState().unplacedCards[0].id;
    useBoardStore.getState().placeCard(cardId, 0, 0);
    expect(useBoardStore.getState().board.cards).toHaveLength(1);
    useBoardStore.getState().undo();
    expect(useBoardStore.getState().board.cards).toHaveLength(0);
  });

  describe("되돌리기, 다시 하기와 카드 서랍", () => {
    const store = () => useBoardStore.getState();
    const onBoard = () => store().board.cards.map((card) => card.text);
    const inDrawer = () => store().unplacedCards.map((card) => card.text);
    function placeFirst(text: string) {
      store().hydrate(makeSession());
      store().addCard(text);
      const cardId = store().unplacedCards[0].id;
      store().placeCard(cardId, 0, 0);
      return cardId;
    }

    it("칠판에 놓은 것을 되돌리면 카드가 서랍으로 돌아가고, 다시 하면 칠판에만 있다", () => {
      placeFirst("뿌리");
      store().addCard("줄기"); // 그 사이에 새로 쓴 카드도 사라지지 않는다
      store().undo();
      expect([onBoard(), inDrawer()]).toEqual([[], ["줄기", "뿌리"]]);
      store().redo();
      expect([onBoard(), inDrawer()]).toEqual([["뿌리"], ["줄기"]]);
    });

    it("칠판에서 뺀 것을 되돌리면 칠판에만 있고, 다시 하면 서랍에만 있다", () => {
      store().removeFromBoard(placeFirst("뿌리"));
      expect([onBoard(), inDrawer()]).toEqual([[], ["뿌리"]]);
      store().undo();
      expect([onBoard(), inDrawer()]).toEqual([["뿌리"], []]);
      store().redo();
      expect([onBoard(), inDrawer()]).toEqual([[], ["뿌리"]]);
    });

    it("아예 지운 카드는 되돌리면 칠판에 나오고, 다시 하면 서랍에도 남지 않는다", () => {
      store().deleteCard(placeFirst("뿌리"));
      store().undo();
      expect([onBoard(), inDrawer()]).toEqual([["뿌리"], []]);
      store().redo();
      expect([onBoard(), inDrawer()]).toEqual([[], []]);
      store().undo();
      store().undo();
      expect([onBoard(), inDrawer()]).toEqual([[], ["뿌리"]]);
    });
  });

  it("groups selected cards into a named box", () => {
    useBoardStore.getState().hydrate(makeSession());
    useBoardStore.getState().addCard("뿌리");
    useBoardStore.getState().addCard("줄기");
    const [u1, u2] = useBoardStore.getState().unplacedCards;
    useBoardStore.getState().placeCard(u1.id, 0, 0);
    useBoardStore.getState().placeCard(u2.id, 100, 0);
    const [c1, c2] = useBoardStore.getState().board.cards;
    useBoardStore.getState().setGroupSelection([c1.id, c2.id]);
    useBoardStore.getState().createBox("식물의 몸");
    const { board, groupSelection } = useBoardStore.getState();
    expect(board.boxes).toHaveLength(1);
    expect(board.boxes[0].cardIds.sort()).toEqual([c1.id, c2.id].sort());
    expect(groupSelection).toHaveLength(0);
  });

  it("creates a link on the second card tap, in order", () => {
    useBoardStore.getState().hydrate(makeSession());
    useBoardStore.getState().addCard("뿌리");
    useBoardStore.getState().addCard("줄기");
    const [u1, u2] = useBoardStore.getState().unplacedCards;
    useBoardStore.getState().placeCard(u1.id, 0, 0);
    useBoardStore.getState().placeCard(u2.id, 100, 0);
    const [c1, c2] = useBoardStore.getState().board.cards;
    const first = useBoardStore.getState().startOrCompleteLink(c1.id);
    expect(first.kind).toBe("started");
    const second = useBoardStore.getState().startOrCompleteLink(c2.id);
    expect(second.kind).toBe("needsLabel");
    const { board } = useBoardStore.getState();
    expect(board.lines).toHaveLength(1);
    expect(board.lines[0]).toMatchObject({ from: c1.id, to: c2.id, label: null });
  });

  it("가까운 카드끼리 이어도 카드 자리는 그대로다", () => {
    useBoardStore.getState().hydrate(makeSession());
    useBoardStore.getState().addCard("뿌리");
    useBoardStore.getState().addCard("줄기");
    const [u1, u2] = useBoardStore.getState().unplacedCards;
    useBoardStore.getState().placeCard(u1.id, 40, 50);
    useBoardStore.getState().placeCard(u2.id, 190, 50); // "전체 놓기"의 옆자리
    const before = useBoardStore.getState().board.cards;
    useBoardStore.getState().startOrCompleteLink(u1.id);
    useBoardStore.getState().startOrCompleteLink(u2.id);
    expect(useBoardStore.getState().board.lines).toHaveLength(1);
    expect(useBoardStore.getState().board.cards).toEqual(before);
  });

  it("cancels linking when the same card is tapped twice", () => {
    useBoardStore.getState().hydrate(makeSession());
    useBoardStore.getState().addCard("뿌리");
    const cardId = useBoardStore.getState().unplacedCards[0].id;
    useBoardStore.getState().placeCard(cardId, 0, 0);
    const [c1] = useBoardStore.getState().board.cards;
    useBoardStore.getState().startOrCompleteLink(c1.id);
    const result = useBoardStore.getState().startOrCompleteLink(c1.id);
    expect(result.kind).toBe("cancelled");
    expect(useBoardStore.getState().board.lines).toHaveLength(0);
  });

  it("gets more specific guidance on repeated presses, resets on a different state", () => {
    useBoardStore.getState().hydrate(makeSession());
    const firstPress = useBoardStore.getState().pressGuide();
    const secondPress = useBoardStore.getState().pressGuide();
    expect(firstPress).not.toBe(secondPress);
    expect(useBoardStore.getState().guideLevel).toBe(2);

    useBoardStore.getState().addCard("뿌리");
    const cardId = useBoardStore.getState().unplacedCards[0].id;
    useBoardStore.getState().placeCard(cardId, 0, 0);
    useBoardStore.getState().pressGuide();
    expect(useBoardStore.getState().guideLevel).toBe(1);
  });

  describe("판서 도구", () => {
    function boardWithCards(texts: string[]) {
      useBoardStore.getState().hydrate(makeSession());
      texts.forEach((text, i) => {
        useBoardStore.getState().addCard(text);
        const id = useBoardStore.getState().unplacedCards[0].id;
        useBoardStore.getState().placeCard(id, i * 150, 0);
      });
      return useBoardStore.getState().board.cards.map((card) => card.id);
    }

    it("묶인 카드를 다른 카드와 또 묶으면 기존 상자를 품은 더 큰 상자가 된다", () => {
      const [a, b, c] = boardWithCards(["가", "나", "다"]);
      const store = useBoardStore.getState();
      store.setGroupSelection([a, b]);
      store.createBox("앞");
      useBoardStore.getState().setGroupSelection([a, c]);
      useBoardStore.getState().createBox("전체");
      const { boxes } = useBoardStore.getState().board;
      expect(boxes).toHaveLength(2);
      expect([...boxes[1].cardIds].sort()).toEqual([a, b, c].sort());
    });

    it("똑같은 카드 묶음은 두 번 만들지 않는다", () => {
      const [a, b] = boardWithCards(["가", "나"]);
      useBoardStore.getState().setGroupSelection([a, b]);
      useBoardStore.getState().createBox("하나");
      useBoardStore.getState().setGroupSelection([a, b]);
      useBoardStore.getState().createBox("둘");
      expect(useBoardStore.getState().board.boxes).toHaveLength(1);
    });

    it("상자 이름을 고치고 지울 수 있고, 지워도 카드는 남는다", () => {
      const [a, b] = boardWithCards(["가", "나"]);
      useBoardStore.getState().setGroupSelection([a, b]);
      useBoardStore.getState().createBox("처음");
      const boxId = useBoardStore.getState().board.boxes[0].id;
      useBoardStore.getState().renameBox(boxId, "고친 이름");
      expect(useBoardStore.getState().board.boxes[0].name).toBe("고친 이름");
      useBoardStore.getState().deleteBox(boxId);
      expect(useBoardStore.getState().board.boxes).toHaveLength(0);
      expect(useBoardStore.getState().board.cards).toHaveLength(2);
    });

    it("선에 말을 비워 저장하면 말 없는 화살표만 남고, 방향도 고칠 수 있다", () => {
      const [a, b] = boardWithCards(["가", "나"]);
      useBoardStore.getState().startOrCompleteLink(a);
      const { lineId } = useBoardStore.getState().startOrCompleteLink(b);
      useBoardStore.getState().setLinkLabel(lineId!, "  ", "both");
      expect(useBoardStore.getState().board.lines[0]).toMatchObject({ label: null, direction: "both" });
    });

    it("이미 이은 두 카드는 방향이 반대여도 또 이을 수 없다", () => {
      const [a, b] = boardWithCards(["가", "나"]);
      useBoardStore.getState().startOrCompleteLink(a);
      const first = useBoardStore.getState().startOrCompleteLink(b);
      useBoardStore.getState().startOrCompleteLink(b);
      const again = useBoardStore.getState().startOrCompleteLink(a);
      expect(again).toEqual({ kind: "duplicate", lineId: first.lineId });
      expect(useBoardStore.getState().board.lines).toHaveLength(1);
      expect(useBoardStore.getState().linkFrom).toBeNull();
    });

    it("같은 수업을 다시 불러와도 아직 놓지 않은 카드는 남는다", () => {
      useBoardStore.getState().hydrate(makeSession());
      useBoardStore.getState().addCard("남는 카드");
      useBoardStore.getState().hydrate(makeSession());
      expect(useBoardStore.getState().unplacedCards).toHaveLength(1);
    });
  });

  it("판서를 저장하지 못하면 단계를 바꾸지 않는다", async () => {
    useBoardStore.getState().hydrate({ ...makeSession(), step: "board" });
    const save = vi.spyOn(api, "saveBoard").mockRejectedValue(new Error("연결 실패"));
    const setStep = vi.spyOn(api, "setSessionStep");
    expect(await useBoardStore.getState().goToStep("keywords")).toBe(false);
    expect(useBoardStore.getState()).toMatchObject({ step: "board", saveStatus: "error" });
    expect(setStep).not.toHaveBeenCalled();
    save.mockRestore();
    setStep.mockRestore();
  });
});
