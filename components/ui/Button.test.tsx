import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "@/components/ui/Button";

describe("Button", () => {
  it("calls onClick when pressed", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>시작</Button>);
    await userEvent.click(screen.getByRole("button", { name: "시작" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("meets the 44px minimum touch target (docs/screens.md 3-1)", () => {
    render(<Button>시작</Button>);
    // Figma 버튼 높이는 56px(h-14)로, 44px 기준보다 크다.
    expect(screen.getByRole("button", { name: "시작" })).toHaveClass("h-14");
  });

  it("shows the reason next to a disabled button", () => {
    render(
      <Button disabled reason="카드를 3개만 더 써볼까요?">
        다음
      </Button>,
    );
    expect(screen.getByRole("button", { name: "다음" })).toBeDisabled();
    expect(screen.getByText("카드를 3개만 더 써볼까요?")).toBeInTheDocument();
  });
});
