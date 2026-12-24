import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Input } from "@/components/ui/Input";

describe("Input", () => {
  it("links the label to the input", () => {
    render(<Input label="보호자 이름" />);
    expect(screen.getByLabelText("보호자 이름")).toBeInTheDocument();
  });

  it("shows an error message under the field and marks it invalid", () => {
    render(<Input label="이메일" error="이메일 형식이 아니에요" />);
    const input = screen.getByLabelText("이메일");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("이메일 형식이 아니에요");
  });

  it("has no error state when none is given", () => {
    render(<Input label="이메일" />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
