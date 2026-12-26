import { Suspense } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import QuestionPage from "@/app/session/[id]/question/page";
import { api } from "@/lib/api";
import type { Child, Session, Utterance } from "@/lib/types";

const { push, replace } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const router = { push, replace };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/components/world/StudentWorld", () => ({ STUDENT_SEAT: [0, 0, 0], StudentWorld: () => null }));
vi.mock("@/components/board/ReadOnlyBoardFrame", () => ({
  ReadOnlyBoardFrame: ({ highlightLineId, children }: { highlightLineId: string; children: React.ReactNode }) => (
    <div data-testid="board" data-line={highlightLineId}>
      {children}
    </div>
  ),
}));
vi.mock("@/lib/sound/sfx", () => ({ playSfx: vi.fn(), setMicBusy: vi.fn() }));

function session(utterances: Utterance[] = []): Session {
  const words = ["근육", "뼈", "심장"];
  return {
    id: "s1",
    childId: "c1",
    step: "question",
    board: {
      cards: words.map((text, i) => ({ id: `k${i}`, text, x: 0, y: 0 })),
      boxes: [],
      lines: [
        { id: "l1", from: "k0", to: "k1", label: null },
        { id: "l2", from: "k1", to: "k2", label: null },
      ],
    },
    utterances,
  } as unknown as Session;
}

const answerTo = (lineId: string, text: string, id = `${lineId}-${text}`) =>
  ({ id, kind: "answer", lineId, confirmedText: text }) as unknown as Utterance;

async function open(first: Session) {
  let saved = first.utterances;
  vi.spyOn(api, "getSession").mockResolvedValue(first);
  vi.spyOn(api, "getChildren").mockResolvedValue([] as Child[]);
  vi.spyOn(api, "setSessionStep").mockResolvedValue(undefined as never);
  vi.spyOn(api, "saveUtterance").mockImplementation(async (_id, utterance) => {
    saved = [...saved, utterance];
    return session(saved);
  });
  const params = Promise.resolve({ id: "s1" });
  await act(async () => {
    render(
      <Suspense>
        <QuestionPage params={params} />
      </Suspense>,
    );
  });
  await typed();
}

// 글자가 한 자씩 다 나올 때까지 기다린다
const typed = () => act(async () => vi.advanceTimersByTimeAsync(4_000));
const button = (name: string) => screen.queryByRole("button", { name });
const said = () => screen.getByRole("log").textContent;
const line = () => screen.getByTestId("board").dataset.line;

async function press(name: string) {
  await act(async () => fireEvent.click(button(name)!));
  await typed();
}

async function write(text: string) {
  await press("여기를 눌러 글로 써 보세요");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
}

describe("질문받기 (C4)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    push.mockClear();
  });

  it("이전 질문으로 돌아가면 질문과 전에 한 답이 보이고, 다시 답하지 않아도 다음으로 간다", async () => {
    await open(session());
    expect(button("이전 질문")).toBeNull();
    await write("근육이 당겨서");
    await press("다 썼어요");
    expect(said()).toBe("근육이 당겨서");
    await press("다음");
    expect(line()).toBe("l2");
    expect(button("확인 문제로")).toBeDisabled();

    await press("이전 질문");
    expect(line()).toBe("l1");
    expect(said()).toBe("근육이 당겨서");
    expect(screen.getByText("근육과 뼈는 왜 이어져 있어요?")).toBeInTheDocument();
    expect(button("이전 질문")).toBeNull();
    await press("다음");
    expect(line()).toBe("l2");
    expect(api.saveUtterance).toHaveBeenCalledOnce();
  });

  it("다시 들어와도 저장된 답 중 가장 최근 답이 보인다", async () => {
    await open(session([answerTo("l1", "처음 답"), answerTo("l2", "다른 질문의 답"), answerTo("l1", "고친 답")]));
    expect(said()).toBe("고친 답");
    expect(button("다음")).toBeEnabled();
  });

  it("쓰던 글은 다른 질문으로 옮겨 가지 않는다", async () => {
    await open(session());
    await write("첫 질문에 쓰던 글");
    await press("넘어가기");
    await write("");
    expect(screen.getByRole("textbox")).toHaveValue("");
  });
});
