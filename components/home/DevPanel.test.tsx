import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { DevPanel } from "@/components/home/DevPanel";

afterEach(() => vi.unstubAllEnvs());

// 배포한 사이트에서 설정값이 이럴 때 개발자 버튼이 보이는지
function shownOnDeploy(setting: string | undefined): boolean {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_ENABLE_DEV", setting);
  render(<DevPanel childId="1" teacher="girl" animal="cat" />);
  return screen.queryByRole("button", { name: "개발자" }) !== null;
}

describe("DevPanel", () => {
  it("배포한 사이트에서는 설정값이 true일 때만 보인다", () => {
    expect(shownOnDeploy("true")).toBe(true);
  });

  it.each([undefined, "", "false"])("설정값이 %s이면 보이지 않는다", (setting) => {
    expect(shownOnDeploy(setting)).toBe(false);
  });
});
