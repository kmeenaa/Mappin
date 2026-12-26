import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { GardenPrompt } from "@/components/home/GardenPrompt";
import { copy } from "@/content/copy";

vi.mock("@/components/world/TutorialOwl", () => ({ TutorialOwl: () => null }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("누르지 않으면 오래 지나도 닫히지 않고, 나중에를 누르면 닫힌다", () => {
  const onClose = vi.fn();
  render(<GardenPrompt line="안녕" busy={false} canWater onWater={vi.fn()} onClose={onClose} />);
  act(() => {
    vi.advanceTimersByTime(10 * 60 * 1000);
  });
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: copy.homeB0.garden.later }));
  expect(onClose).toHaveBeenCalledTimes(1);
});
