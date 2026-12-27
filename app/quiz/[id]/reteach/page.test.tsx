import { Suspense } from "react";
import { act, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import QuizReteachPage from "@/app/quiz/[id]/reteach/page";
import { api } from "@/lib/api";
import type { Child, Quiz, QuizItem, QuizResult, Session } from "@/lib/types";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams("item=1"),
}));
vi.mock("@/components/world/StudentWorld", () => ({ StudentWorld: () => null }));
vi.mock("@/components/world/StudentWave", () => ({ StudentWave: () => null }));

const CHOICES = { "1": "뼈가 짧아져서", "2": "안쪽 근육이 줄어서", "3": "바깥쪽 근육이 줄어서", "4": "뼈가 혼자 올라가서" };
const WRONG = { state: "unknown", aiCorrect: false, canReExplain: true, reExplainsLeft: 2, correctAnswer: null, answerReason: null };

async function open(item: Partial<QuizItem>, result: Partial<QuizResult>) {
  const quizItem = {
    itemId: "1",
    prompt: "아래팔뼈가 올라가는 까닭은?",
    qtype: "multiple_choice",
    choices: CHOICES,
    aiReason: null,
    hints: [],
    hintSteps: 0,
    canHint: false,
    ...item,
    result: { attemptNo: 0, aiLine: null, evidence: [], ...WRONG, ...result },
  } as unknown as QuizItem;
  const quiz = { id: "q1", lessonId: "l1", sessionId: "s1", roundNo: 1, kind: "quiz", dueDate: "2026-01-01", status: "in_progress", followup: null, items: [quizItem] };
  vi.spyOn(api, "getQuiz").mockResolvedValue(quiz as unknown as Quiz);
  vi.spyOn(api, "getSession").mockResolvedValue({ id: "s1", childId: "c1", board: { cards: [], boxes: [], lines: [] } } as unknown as Session);
  vi.spyOn(api, "getChildren").mockResolvedValue([] as Child[]);
  const params = Promise.resolve({ id: "q1" });
  await act(async () => {
    render(
      <Suspense>
        <QuizReteachPage params={params} />
      </Suspense>,
    );
  });
}
const choices = () => within(screen.getByRole("list", { name: "보기" })).getAllByRole("listitem").map((li) => li.textContent);

describe("다시 설명하기 (D4)", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn(); // jsdom에는 없다
  });

  it("객관식이면 문제 아래에 보기를 모두 보여주고, 정답은 아직 보여주지 않는다", async () => {
    await open({ aiAnswer: "모르겠어요" }, {});
    expect(choices()).toEqual(["①뼈가 짧아져서", "②안쪽 근육이 줄어서", "③바깥쪽 근육이 줄어서", "④뼈가 혼자 올라가서"]);
    expect(screen.queryByText(/^정답:/)).toBeNull();
  });

  it("학생이 고른 답은 번호와 보기 글을 함께 보여준다", async () => {
    await open({ aiAnswer: "3" }, { state: "wrong" });
    expect(screen.getByText("③ 바깥쪽 근육이 줄어서")).toBeTruthy();
  });

  it("학생이 맞히면 정답도 번호와 함께 보여준다", async () => {
    await open({ aiAnswer: "2" }, { state: "correct", aiCorrect: true, canReExplain: false, correctAnswer: "2" });
    expect(screen.getByText("② 안쪽 근육이 줄어서")).toBeTruthy();
    expect(screen.getByText("정답: ② 안쪽 근육이 줄어서")).toBeTruthy();
  });

  it("객관식이 아니면 보기가 없고 답만 보여준다", async () => {
    await open({ qtype: "ox", choices: undefined, aiAnswer: "X" }, { state: "correct", aiCorrect: true, canReExplain: false, correctAnswer: "X" });
    expect(screen.queryByRole("list", { name: "보기" })).toBeNull();
    expect(screen.getByText("정답: X")).toBeTruthy();
  });
});
