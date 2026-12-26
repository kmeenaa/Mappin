import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

// 잠든 서버를 흉내 낸다: script에 적은 차례대로 답하고, 다 쓰면 계속 정상으로 답한다.
type Reply = "끊김" | Response;
let script: Reply[] = [];
let sent: string[] = [];
let request: typeof import("@/lib/api/backend/request");

const schema = z.object({ ok: z.boolean() });
const down = () => new Response("<html>502</html>", { status: 502 });
const refuse = (status: number, detail: string) => new Response(JSON.stringify({ detail }), { status });

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules(); // 서버가 깨어 있다고 기억한 것을 지운다
  script = [];
  sent = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    sent.push(`${init.method} ${new URL(url).pathname}`);
    const reply = script.shift() ?? new Response(JSON.stringify({ ok: true }));
    if (reply === "끊김") throw new TypeError("NetworkError when attempting to fetch resource.");
    return reply;
  });
  request = await import("@/lib/api/backend/request");
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("서버가 깨어나는 동안", () => {
  it("읽기는 답이 올 때까지 다시 시도한다", async () => {
    script = ["끊김", down(), "끊김"];
    const result = request.get("/a", schema);
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(result).resolves.toEqual({ ok: true });
    expect(sent).toEqual(Array(4).fill("GET /a"));
  });

  it("끝내 답이 없으면 아이가 읽을 수 있는 말로 멈춘다", async () => {
    script = Array(100).fill("끊김");
    const result = expect(request.get("/a", schema)).rejects.toThrow("잠깐 문제가 생겼어요");
    await vi.advanceTimersByTimeAsync(90_000);
    await result;
    expect(sent.length).toBeLessThanOrEqual(30);
  });

  it("인터넷이 끊긴 것이면 기다리지 않는다", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    script = ["끊김"];
    await expect(request.get("/a", schema)).rejects.toThrow("잠깐 문제가 생겼어요");
    expect(sent).toHaveLength(1);
  });

  it("서버가 이유를 말한 오류는 다시 시도하지 않는다", async () => {
    script = [refuse(503, "AI 학생이 지금 시험을 볼 수 없어요."), refuse(404, "없어요.")];
    await expect(request.get("/a", schema)).rejects.toThrow("AI 학생이 지금");
    await expect(request.get("/a", schema)).rejects.toThrow("없어요.");
    expect(sent).toHaveLength(2);
  });

  it("저장은 서버가 깨어난 것을 확인한 뒤 한 번만 보낸다", async () => {
    script = ["끊김", "끊김"];
    const result = request.write("POST", "/b", schema, { x: 1 });
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(result).resolves.toEqual({ ok: true });
    expect(sent).toEqual(["GET /health", "GET /health", "GET /health", "POST /b"]);
  });

  it("방금 답한 서버에는 확인 없이 바로 저장하고, 실패해도 반복하지 않는다", async () => {
    await request.get("/a", schema);
    script = ["끊김"];
    await expect(request.write("POST", "/b", schema, {})).rejects.toThrow("잠깐 문제가 생겼어요");
    expect(sent).toEqual(["GET /a", "POST /b"]);
  });
});
