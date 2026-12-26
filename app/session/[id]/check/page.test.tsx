import { Suspense } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CheckPage from "@/app/session/[id]/check/page";
import { api } from "@/lib/api";
import type { AIState, Child, FinishSessionResult, Quiz, QuizItem, Session } from "@/lib/types";

const { push, replace, query } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), query: { value: "" } }));
const router = { push, replace };
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(query.value),
}));
vi.mock("@/components/world/StudentWorld", () => ({ StudentWorld: () => null }));
vi.mock("@/lib/sound/sfx", () => ({
  playSfx: vi.fn(),
  preloadPencil: vi.fn(),
  startPencil: vi.fn(),
  stopPencil: vi.fn(),
  setMicBusy: vi.fn(),
}));

function item(itemId: string, state: AIState): QuizItem {
  return {
    itemId,
    prompt: `문제 ${itemId}`,
    qtype: "ox",
    choices: null,
    aiAnswer: "O",
    aiReason: null,
    hints: [],
    canHint: false,
    result: { state, aiCorrect: state === "correct", aiLine: null, attemptNo: 0, reExplainsLeft: state === "correct" ? 0 : 2 },
  } as unknown as QuizItem;
}

function quiz(status: Quiz["status"], states: AIState[]): Quiz {
  const items = status === "scheduled" ? [] : states.map((state, i) => item(String(i + 1), state));
  return { id: "q0", lessonId: "l1", sessionId: "s1", roundNo: 0, kind: "basic", dueDate: "2026-01-01", status, followup: null, items };
}

async function open(first: Quiz, started: Quiz = first, failFirst = false) {
  vi.spyOn(api, "getSession").mockResolvedValue({ id: "s1", childId: "c1", board: { cards: [], boxes: [], lines: [] } } as unknown as Session);
  vi.spyOn(api, "getChildren").mockResolvedValue([] as Child[]);
  vi.spyOn(api, "getLessons").mockResolvedValue([]);
  vi.spyOn(api, "getCurrentChildId").mockResolvedValue(null);
  vi.spyOn(api, "finishSession").mockResolvedValue({ basicQuiz: first } as unknown as FinishSessionResult);
  const start = vi.spyOn(api, "startQuiz").mockResolvedValue(started);
  if (failFirst) start.mockRejectedValueOnce(new Error("503"));
  vi.spyOn(api, "finishQuiz").mockResolvedValue({ ...started, status: "done" });
  const params = Promise.resolve({ id: "s1" });
  await act(async () => {
    render(
      <Suspense>
        <CheckPage params={params} />
      </Suspense>,
    );
  });
}

// 한 문제씩 공개되므로 조금씩 여러 번 시간을 보낸다
async function pass(ms: number) {
  for (let t = 0; t < ms; t += 200) await act(async () => vi.advanceTimersByTimeAsync(200));
}
const button = (name: string) => screen.queryByRole("button", { name });
const marks = () => screen.queryAllByLabelText(/^(맞았어요!|헷갈렸어요)$/).map((mark) => mark.textContent);

describe("확인 문제 (C5)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Element.prototype.scrollIntoView = vi.fn(); // jsdom에는 없다
    query.value = "";
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    push.mockClear();
    replace.mockClear();
  });

  it("학생이 다 풀고 채점하러 가기를 눌러야 O와 X가 나오고, 틀린 문제만 다시 설명한다", async () => {
    const states: AIState[] = ["correct", "wrong", "correct"];
    await open(quiz("scheduled", states), quiz("in_progress", states));
    expect(button("채점하러 가기")).toBeNull();
    await pass(6_200);
    expect(marks()).toEqual([]);

    fireEvent.click(button("채점하러 가기")!);
    expect(button("다시 설명하러 가기")).toBeNull();
    await pass(2_600);
    expect(marks()).toEqual(["O", "X", "O"]);

    fireEvent.click(button("다시 설명하러 가기")!);
    expect(screen.getByText("문제 2")).toBeInTheDocument();
    // 다시 설명할 다른 문제가 없으므로 "다음 문제"가 아니라 마치는 버튼이고, 아직은 누를 수 없다
    expect(button("수업 마치기")).toBeDisabled();
  });

  it("모두 맞았으면 채점 결과에서 바로 수업을 마친다", async () => {
    await open(quiz("in_progress", ["correct", "correct", "correct"]));
    expect(api.startQuiz).not.toHaveBeenCalled(); // 이미 푼 문제는 다시 풀지 않고 결과부터 보여 준다
    await pass(2_600);
    await act(async () => fireEvent.click(button("수업 마치기")!));
    expect(api.finishQuiz).toHaveBeenCalledExactlyOnceWith("q0");
    expect(push).toHaveBeenCalledWith("/session/s1/done");
  });

  it("판서를 고치고 돌아오면 다시 설명하던 문제를 연다", async () => {
    query.value = "item=3";
    await open(quiz("in_progress", ["wrong", "correct", "wrong"]));
    expect(screen.getByText("문제 3")).toBeInTheDocument();
    expect(button("다음 문제")).toBeDisabled();
  });

  it("학생이 풀지 못했으면 다시 해볼 수 있다", async () => {
    await open(quiz("scheduled", []), quiz("in_progress", ["correct"]), true);
    await act(async () => fireEvent.click(button("다시 해보기")!));
    expect(api.startQuiz).toHaveBeenCalledTimes(2);
    await pass(6_200);
    expect(button("채점하러 가기")).toBeInTheDocument();
  });
});
