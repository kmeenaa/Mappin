import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import VerifyPage from "@/app/signup/verify/page";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => vi.stubEnv("NODE_ENV", "production"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const skipButton = () => screen.queryByRole("button", { name: copy.verify.devSkip });

describe("배포한 사이트의 인증 건너뛰기 버튼", () => {
  it.each([undefined, "", "false"])("설정값이 %s이면 보이지 않는다", (setting) => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_DEV", setting);
    render(<VerifyPage />);
    expect(skipButton()).toBeNull();
  });

  it("설정값이 true이면 보이고, 누르면 가입을 마치고 아이 프로필로 간다", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_DEV", "true");
    const signup = vi.spyOn(api, "completeSignup").mockResolvedValue();
    render(<VerifyPage />);
    fireEvent.click(skipButton()!);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/signup/child"));
    expect(signup).toHaveBeenCalledTimes(1);
  });
});
