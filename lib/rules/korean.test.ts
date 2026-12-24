import { describe, expect, it } from "vitest";
import { withEun, withGwa } from "@/lib/rules/korean";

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
