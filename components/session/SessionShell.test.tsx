import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SessionShell } from "@/components/session/SessionShell";
import type { LessonStep } from "@/lib/types";

function show(currentStep: LessonStep, onStepBack?: (step: LessonStep) => void) {
  render(
    <SessionShell currentStep={currentStep} saveStatus="saved" onExit={() => {}} onStepBack={onStepBack}>
      {null}
    </SessionShell>,
  );
  return screen.queryAllByRole("button", { name: /돌아가기/ }).map((button) => button.textContent);
}

describe("수업 진행 단계", () => {
  it("지나온 단계만 누를 수 있고, 누르면 그 단계를 알려 준다", async () => {
    const onStepBack = vi.fn();
    expect(show("question", onStepBack)).toEqual(["노트", "판서", "설명"]);
    await userEvent.click(screen.getByRole("button", { name: "판서 단계로 돌아가기" }));
    expect(onStepBack).toHaveBeenCalledExactlyOnceWith("board");
  });

  it.each(["keywords", "check", "done"] as const)("%s 단계에서는 돌아갈 단계가 없다", (step) => {
    expect(show(step, vi.fn())).toEqual([]);
  });
});
