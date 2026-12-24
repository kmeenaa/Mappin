import { describe, expect, it } from "vitest";
import { dueDateLabel } from "@/lib/rules/dueDateLabel";

describe("dueDateLabel", () => {
  it("내일이면 '내일'이라고 한다", () => {
    const today = new Date(2026, 11, 22); // 2026-12-22 (화)
    expect(dueDateLabel("2026-12-23", today)).toBe("내일");
  });

  it("내일이 아니면 실제 요일로 바꾼다", () => {
    const today = new Date(2026, 11, 22); // 화
    // 2026-12-29는 화요일 (일주일 뒤)
    expect(dueDateLabel("2026-12-29", today)).toBe("화요일");
  });
});
