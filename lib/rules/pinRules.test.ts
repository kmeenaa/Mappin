import { describe, expect, it } from "vitest";
import { pinProblem } from "@/lib/rules/pinRules";

describe("pinProblem", () => {
  it("숫자 4자리가 아니면 format", () => {
    for (const pin of ["", "123", "12345", "12a4", "١٢٣٤"]) expect(pinProblem(pin)).toBe("format");
  });
  it("같은 숫자 4개는 same", () => {
    expect(pinProblem("1111")).toBe("same");
    expect(pinProblem("0000")).toBe("same");
  });
  it("이어진 숫자는 sequence", () => {
    for (const pin of ["0123", "1234", "6789", "4321", "3210"]) expect(pinProblem(pin)).toBe("sequence");
  });
  it("그 밖의 4자리는 통과", () => {
    for (const pin of ["1357", "2580", "1243", "9090"]) expect(pinProblem(pin)).toBeNull();
  });
});
