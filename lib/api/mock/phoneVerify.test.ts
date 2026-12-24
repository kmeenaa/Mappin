import { beforeEach, describe, expect, it } from "vitest";
import { mockRequestPhoneCode, mockVerifyPhoneCode } from "@/lib/api/mock/phoneVerify";

beforeEach(() => {
  localStorage.clear();
});

describe("mockVerifyPhoneCode", () => {
  it("000000이면 성공한다", () => {
    mockRequestPhoneCode("010-1234-5678");
    const result = mockVerifyPhoneCode("000000");
    expect(result).toEqual({ success: true, expired: false, attemptsLeft: 5 });
  });

  it("코드를 받기 전에는 실패하고 만료로 처리한다", () => {
    expect(mockVerifyPhoneCode("000000")).toEqual({ success: false, expired: true, attemptsLeft: 0 });
  });

  it("틀리면 남은 시도 횟수가 줄어들고, 5번 틀리면 다시 받아야 한다", () => {
    mockRequestPhoneCode("010-1234-5678");
    expect(mockVerifyPhoneCode("111111")).toEqual({ success: false, expired: false, attemptsLeft: 4 });
    expect(mockVerifyPhoneCode("111111")).toEqual({ success: false, expired: false, attemptsLeft: 3 });
    expect(mockVerifyPhoneCode("111111")).toEqual({ success: false, expired: false, attemptsLeft: 2 });
    expect(mockVerifyPhoneCode("111111")).toEqual({ success: false, expired: false, attemptsLeft: 1 });
    expect(mockVerifyPhoneCode("111111")).toEqual({ success: false, expired: true, attemptsLeft: 0 });
    // 5번 틀린 뒤에는 코드가 지워져서, 맞는 코드를 넣어도 다시 받아야 한다.
    expect(mockVerifyPhoneCode("000000")).toEqual({ success: false, expired: true, attemptsLeft: 0 });
  });
});
