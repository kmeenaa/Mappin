import { describe, expect, it } from "vitest";
import { withEun, withGwa, withIeyo } from "@/lib/rules/korean";

describe("withGwa", () => {
  it("받침이 있으면 '과'", () => {
    expect(withGwa("심장")).toBe("심장과");
  });
  it("받침이 없으면 '와'", () => {
    expect(withGwa("허파")).toBe("허파와");
  });
});

describe("withEun", () => {
  it("받침이 있으면 '은'", () => {
    expect(withEun("심장")).toBe("심장은");
  });
  it("받침이 없으면 '는'", () => {
    expect(withEun("허파")).toBe("허파는");
  });
});

describe("withIeyo", () => {
  it("받침이 있으면 '이에요', 없으면 '예요'", () => {
    expect(withIeyo("호흡")).toBe("호흡이에요");
    expect(withIeyo("소화")).toBe("소화예요");
    expect(withIeyo("운동할 때의 변화")).toBe("운동할 때의 변화예요");
    expect(withIeyo("뼈와 근육")).toBe("뼈와 근육이에요");
  });
});
