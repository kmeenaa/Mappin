import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { httpApi as api } from "@/lib/api/http";

// 백엔드 대신 정해 둔 응답을 돌려주고, 무엇을 보냈는지 적어 둔다.
type Call = { request: string; body: unknown; token: string | null };
let calls: Call[];
let replies: Record<string, unknown>;
const assign = vi.fn();

const PASSWORD = "forest-school-1";
const CHILD = {
  id: 11,
  nickname: "별빛",
  grade: 5,
  teacher: "girl",
  pet: null,
  has_pin: false,
  welcomed_at: null,
  practice_done_at: null,
  voice_allowed: true,
  friends_allowed: false,
};
const agreed = (value: boolean) => ({ agreed: value, version: "검토 전 예시", at: "2026-12-24T10:00:00+09:00" });
const CONSENTS = {
  terms: agreed(true),
  child_data: agreed(true),
  voice: agreed(true),
  research: agreed(false),
  friends_visibility: agreed(false),
};
const refuse = (status: number, detail: string) => new Response(JSON.stringify({ detail }), { status });
const last = () => calls.at(-1)!;

beforeEach(() => {
  localStorage.clear();
  calls = [];
  assign.mockClear();
  replies = {
    "POST /auth/signup": { token: "token-1", expires_at: "2027-01-23T10:00:00+09:00" },
    "POST /auth/login": { token: "token-2", expires_at: "2027-01-23T10:00:00+09:00" },
    "POST /auth/logout": new Response(null, { status: 204 }),
    "GET /children": [CHILD],
    "GET /consents": CONSENTS,
  };
  vi.stubGlobal("location", { ...window.location, assign });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const request = `${init.method} ${new URL(url).pathname}`;
    if (request === "GET /health") return new Response(JSON.stringify({ status: "ok" }));
    calls.push({
      request,
      body: init.body ? JSON.parse(init.body as string) : undefined,
      token: new Headers(init.headers).get("Authorization"),
    });
    const reply = replies[request];
    if (reply === undefined) return refuse(404, `없는 주소: ${request}`);
    return reply instanceof Response ? reply.clone() : new Response(JSON.stringify(reply));
  });
});

afterEach(() => vi.unstubAllGlobals());

const signUp = () =>
  api.completeSignup({
    name: "보호자",
    email: "parent@example.com",
    password: PASSWORD,
    consents: { terms: true, childData: true, voice: true, research: false, friendsVisibility: false },
  });

describe("서버에 연결한 가입과 로그인", () => {
  it("가입하면 동의와 문서 버전을 함께 보내고 로그인된 상태가 된다", async () => {
    expect(await api.isLoggedIn()).toBe(false);
    await signUp();
    expect(last()).toEqual({
      request: "POST /auth/signup",
      token: null,
      body: {
        name: "보호자",
        email: "parent@example.com",
        password: PASSWORD,
        consents: { terms: true, child_data: true, voice: true, research: false, friends_visibility: false },
        consent_version: "검토 전 예시",
      },
    });
    expect(await api.isLoggedIn()).toBe(true);
    expect((await api.getMyChildren())[0]).toMatchObject({ id: "11", teacher: "girl", student: null, hasPin: false });
    expect(last().token).toBe("Bearer token-1");
  });

  it("비밀번호와 이메일을 이 기기에 남기지 않는다", async () => {
    await signUp();
    await api.login("parent@example.com", PASSWORD);
    const stored = JSON.stringify({ ...localStorage });
    expect(stored).toContain("token-2");
    expect(stored).not.toContain(PASSWORD);
    expect(stored).not.toContain("parent@example.com");
  });

  it("비밀번호가 틀리면 로그인되지 않고, 로그인 화면으로 다시 보내지도 않는다", async () => {
    replies["POST /auth/login"] = refuse(401, "이메일이나 비밀번호가 맞지 않아요.");
    await expect(api.login("parent@example.com", "wrong")).rejects.toThrow("맞지 않아요");
    expect(await api.isLoggedIn()).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });

  it("로그아웃하면 서버의 로그인도 끊고, 고른 아이를 비운다", async () => {
    await signUp();
    await api.selectChild("11");
    await api.logout();
    expect(await api.isLoggedIn()).toBe(false);
    expect(await api.getCurrentChildId()).toBeNull();
    await vi.waitFor(() => expect(last()).toMatchObject({ request: "POST /auth/logout", token: "Bearer token-1" }));
  });

  it("로그인이 끝났으면 토큰을 지우고 로그인 화면으로 보낸다", async () => {
    await signUp();
    replies["GET /children"] = refuse(401, "다시 로그인해 주세요.");
    const settled = vi.fn();
    api.getMyChildren().then(settled, settled);
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith("/login"));
    expect(await api.isLoggedIn()).toBe(false);
    expect(settled).not.toHaveBeenCalled(); // 화면이 바뀌는 동안 오류를 보여주지 않는다
  });

  it("다시 로그인한 뒤에 도착한 예전 401로 새 로그인을 끊지 않는다", async () => {
    await signUp();
    let answer!: (res: Response) => void;
    const slow = new Promise<Response>((resolve) => (answer = resolve));
    const normal = fetch;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) =>
      url.endsWith("/consents") ? slow : normal(url, init),
    );
    const old = expect(api.getConsents()).rejects.toThrow("다시 로그인");
    await api.login("parent@example.com", PASSWORD);
    answer(refuse(401, "다시 로그인해 주세요."));
    await old;
    expect(await api.isLoggedIn()).toBe(true);
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("서버에 연결한 아이 프로필", () => {
  beforeEach(signUp);

  it("아이 비밀번호는 맞는지만 알려주고, 잠시 막혔을 때도 맞지 않는다고만 한다", async () => {
    replies["POST /children/11/pin/verify"] = { ok: true };
    expect(await api.verifyChildPin("11", "1357")).toBe(true);
    replies["POST /children/11/pin/verify"] = refuse(429, "여러 번 틀려서 잠깐 쉬어야 해요.");
    expect(await api.verifyChildPin("11", "1357")).toBe(false);
    replies["POST /auth/password-check"] = { ok: false };
    expect(await api.verifyGuardianPassword("wrong")).toBe(false);
  });

  it("연결 코드가 맞으면 그 아이의 기기가 되고, 틀리면 null이다", async () => {
    await api.logout();
    replies["POST /connect"] = refuse(404, "코드가 맞지 않아요.");
    expect(await api.connectWithCode("000000")).toBeNull();
    expect(await api.isLoggedIn()).toBe(false);

    replies["POST /connect"] = { token: "token-3", child: CHILD };
    expect(await api.connectWithCode("123456")).toMatchObject({ id: "11", nickname: "별빛" });
    expect(await api.getCurrentChildId()).toBe("11");
    await api.getMyChildren();
    expect(last().token).toBe("Bearer token-3");
  });

  it("학생 고르기, 이름 바꾸기, 개발자 모드가 서버의 pet을 바꾼다", async () => {
    const withPet = { ...CHILD, pet: { animal: "cat", name: "나비" } };
    replies["POST /children/11/pet"] = withPet;
    expect((await api.createStudent("11", "cat", "나비")).student).toEqual({ animal: "cat", name: "나비" });
    replies["PATCH /children/11/pet"] = withPet;
    await api.updateStudentName("11", "나비");
    expect(last().body).toEqual({ name: "나비" });

    replies["GET /children"] = [withPet];
    replies["PUT /dev/children/11/characters"] = withPet;
    await api.devSetCharacters("11", { studentAnimal: "bear" });
    expect(last().body).toEqual({ pet: { animal: "bear", name: "나비" } });
    await api.devSetCharacters("11", { studentAnimal: null });
    expect(last().body).toEqual({ pet: null });
    await api.devSetCharacters("11", { teacher: "boy" });
    expect(last().body).toEqual({ teacher: "boy" });
  });

  it("동의를 화면의 이름으로 바꿔 읽고 쓴다", async () => {
    expect((await api.getConsents()).childData.agreed).toBe(true);
    replies["PUT /consents/friends_visibility"] = { ...CONSENTS, friends_visibility: agreed(true) };
    expect((await api.setConsent("friendsVisibility", true)).friendsVisibility.agreed).toBe(true);
    expect(last().body).toEqual({ agreed: true, version: "검토 전 예시" });
  });

  it("서버가 지우지 못했으면 지웠다고 하지 않고, 탈퇴하면 로그아웃된다", async () => {
    replies["DELETE /children/11/records"] = refuse(403, "보호자 비밀번호를 먼저 확인해 주세요.");
    await expect(api.deleteChildData("11")).rejects.toThrow("보호자 비밀번호");
    replies["DELETE /account"] = refuse(500, "오류");
    await expect(api.deleteAccount()).rejects.toThrow();
    expect(await api.isLoggedIn()).toBe(true);

    replies["DELETE /account"] = new Response(null, { status: 204 });
    await api.deleteAccount();
    expect(await api.isLoggedIn()).toBe(false);
  });
});
