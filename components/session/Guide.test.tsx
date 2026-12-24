import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Guide } from "@/components/session/Guide";

// 테스트 환경에는 3D가 없다. 부엉이 그림 자리만 비워 둔다.
vi.mock("@/components/world/GuideOwl", () => ({ GuideOwl: () => null }));

describe("Guide", () => {
  it("only speaks after being pressed", () => {
    render(<Guide getLine={() => "제일 중요한 카드를 가운데 놓아볼까?"} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows the line from getLine when pressed, and can be closed", async () => {
    const getLine = vi.fn().mockReturnValue("제일 중요한 카드를 가운데 놓아볼까?");
    render(<Guide getLine={getLine} />);
    await userEvent.click(screen.getByRole("button", { name: "교장선생님" }));
    expect(getLine).toHaveBeenCalledOnce();
    expect(screen.getByRole("status")).toHaveTextContent("제일 중요한 카드를 가운데 놓아볼까?");

    await userEvent.click(screen.getByRole("button", { name: "닫기" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("closes when the guide is pressed again, without moving on to the next line", async () => {
    const getLine = vi.fn().mockReturnValue("다음 안내");
    render(<Guide getLine={getLine} />);
    await userEvent.click(screen.getByRole("button", { name: "교장선생님" }));
    expect(screen.getByRole("status")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "교장선생님" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(getLine).toHaveBeenCalledOnce();
  });

  it("closes when pressing outside the guide window, but not when pressing inside it", async () => {
    render(
      <div>
        <button type="button">바깥</button>
        <Guide getLine={() => "안내 한 줄"} />
      </div>,
    );
    await userEvent.click(screen.getByRole("button", { name: "교장선생님" }));

    await userEvent.click(screen.getByText("안내 한 줄"));
    expect(screen.getByRole("status")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "바깥" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
