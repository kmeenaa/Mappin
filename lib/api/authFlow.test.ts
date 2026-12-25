import { beforeEach, describe, expect, it } from "vitest";
import { mockApi as api } from "@/lib/api/mock";
import type { ConsentSelections } from "@/lib/api/client";

const consents: ConsentSelections = {
  terms: true,
  childData: true,
  voice: true,
  research: false,
  friendsVisibility: false,
};

beforeEach(() => {
  localStorage.clear();
});

describe("가입부터 아이 만들기, 로그인까지 이어지는 흐름", () => {
  it("가입 -> 아이 만들기 -> 로그아웃 -> 로그인해도 같은 아이가 보인다", async () => {
    expect(await api.checkEmailAvailable("parent@example.com")).toBe(true);

    await api.completeSignup({ name: "보호자", email: "parent@example.com", password: "pw12345", consents });
    expect(await api.isLoggedIn()).toBe(true);
    expect(await api.checkEmailAvailable("parent@example.com")).toBe(false);

    const child = await api.createChild({ nickname: "토리", teacher: "girl", voiceAllowed: true, friendsAllowed: false });
    expect((await api.getMyChildren()).map((c) => c.id)).toContain(child.id);

    await api.selectChild(child.id);
    expect(await api.getCurrentChildId()).toBe(child.id);

    await api.logout();
    expect(await api.isLoggedIn()).toBe(false);

    await api.login("parent@example.com", "pw12345");
    expect(await api.isLoggedIn()).toBe(true);
    expect((await api.getMyChildren()).map((c) => c.id)).toContain(child.id);
  });

  it("전화 인증 코드가 맞아야 통과한다", async () => {
    await api.requestPhoneCode("010-0000-0000");
    expect(await api.verifyPhoneCode("000000")).toEqual({ success: true, expired: false, attemptsLeft: 5 });
  });

  it("welcome -> student -> practice 순서로 아이 상태가 바뀐다", async () => {
    await api.completeSignup({ name: "보호자", email: "parent2@example.com", password: "pw12345", consents });
    const child = await api.createChild({ nickname: "하루", teacher: "boy", voiceAllowed: false, friendsAllowed: false });

    let updated = await api.markWelcomed(child.id);
    expect(updated.welcomedAt).not.toBeNull();
    expect(updated.student?.name).not.toBeNull();

    updated = await api.createStudent(child.id, "cat", "하루");
    expect(updated.student?.name).toBe("하루");

    updated = await api.markPracticeDone(child.id);
    expect(updated.practiceDoneAt).not.toBeNull();
  });
});
