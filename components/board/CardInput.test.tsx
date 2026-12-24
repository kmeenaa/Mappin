import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CardInput } from "@/components/board/CardInput";

describe("CardInput", () => {
  it("adds a trimmed card on Enter", async () => {
    const onAdd = vi.fn();
    render(<CardInput label="떠오르는 낱말" placeholder="낱말을 쓰고 엔터" onAdd={onAdd} />);
    const input = screen.getByLabelText("떠오르는 낱말");
    await userEvent.type(input, "  뿌리  {Enter}");
    expect(onAdd).toHaveBeenCalledWith("뿌리");
    expect(input).toHaveValue("");
  });

  it("does not add a card while an IME composition is in progress", () => {
    const onAdd = vi.fn();
    render(<CardInput label="떠오르는 낱말" placeholder="낱말을 쓰고 엔터" onAdd={onAdd} />);
    const input = screen.getByLabelText("떠오르는 낱말");

    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: "뿌" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onAdd).not.toHaveBeenCalled();

    fireEvent.compositionEnd(input);
    fireEvent.change(input, { target: { value: "뿌리" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onAdd).toHaveBeenCalledWith("뿌리");
  });

  it("does not add a blank card", async () => {
    const onAdd = vi.fn();
    render(<CardInput label="떠오르는 낱말" placeholder="낱말을 쓰고 엔터" onAdd={onAdd} />);
    await userEvent.type(screen.getByLabelText("떠오르는 낱말"), "   {Enter}");
    expect(onAdd).not.toHaveBeenCalled();
  });
});
