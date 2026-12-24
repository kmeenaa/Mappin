import { beforeEach, describe, expect, it } from "vitest";
import {
  mockCompleteSignup,
  mockCurrentChildId,
  mockCurrentGuardianId,
  mockFindGuardianByEmail,
  mockLogin,
  mockLogout,
  mockSetCurrentChildId,
  mockVerifyCurrentGuardianPassword,
  type ConsentRecord,
} from "@/lib/api/mock/auth";

const consents: ConsentRecord = {
  terms: { agreed: true, version: "v1", at: "2026-01-01T00:00:00.000Z" },
  childData: { agreed: true, version: "v1", at: "2026-01-01T00:00:00.000Z" },
  voice: { agreed: false, version: "v1", at: "2026-01-01T00:00:00.000Z" },
  research: { agreed: false, version: "v1", at: "2026-01-01T00:00:00.000Z" },
  friendsVisibility: { agreed: false, version: "v1", at: "2026-01-01T00:00:00.000Z" },
};

beforeEach(() => {
  localStorage.clear();
});

describe("mockCompleteSignup", () => {
  it("가입하면 바로 로그인 상태가 된다", () => {
    const id = mockCompleteSignup({ name: "보호자", email: "a@example.com", password: "pw1234", consents });
    expect(mockCurrentGuardianId()).toBe(id);
    expect(mockFindGuardianByEmail("a@example.com")?.id).toBe(id);
  });
});

describe("mockLogin", () => {
  it("맞는 이메일/비밀번호면 로그인된다", () => {
    const id = mockCompleteSignup({ name: "보호자", email: "b@example.com", password: "pw1234", consents });
    mockLogout();
    expect(mockLogin("b@example.com", "pw1234")).toBe(id);
    expect(mockCurrentGuardianId()).toBe(id);
  });

  it("이메일이 틀려도, 비밀번호가 틀려도 같은 오류만 던진다", () => {
    mockCompleteSignup({ name: "보호자", email: "c@example.com", password: "pw1234", consents });
    mockLogout();
    expect(() => mockLogin("없는사람@example.com", "pw1234")).toThrow("login-failed");
    expect(() => mockLogin("c@example.com", "틀린비번")).toThrow("login-failed");
  });
});

describe("mockLogout", () => {
  it("로그아웃하면 현재 보호자가 없어진다", () => {
    mockCompleteSignup({ name: "보호자", email: "d@example.com", password: "pw1234", consents });
    mockLogout();
    expect(mockCurrentGuardianId()).toBeNull();
  });
});

describe("mockVerifyCurrentGuardianPassword", () => {
  it("맞는 비밀번호만 통과시킨다", () => {
    mockCompleteSignup({ name: "보호자", email: "e@example.com", password: "pw1234", consents });
    expect(mockVerifyCurrentGuardianPassword("pw1234")).toBe(true);
    expect(mockVerifyCurrentGuardianPassword("틀림")).toBe(false);
  });
});

describe("현재 아이 선택", () => {
  it("선택한 아이 id를 저장하고 돌려준다", () => {
    expect(mockCurrentChildId()).toBeNull();
    mockSetCurrentChildId("child-9");
    expect(mockCurrentChildId()).toBe("child-9");
  });
});
