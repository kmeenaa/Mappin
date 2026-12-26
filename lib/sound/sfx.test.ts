import { beforeEach, describe, expect, it, vi } from "vitest";

// 가짜 Web Audio: 소리가 만들어졌는지만 센다.
function installFakeAudio(state: "running" | "suspended") {
  const created = { oscillators: 0, noises: 0 };
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() });
  const node = () => ({ connect: (next: unknown) => next, start: vi.fn(), stop: vi.fn() });
  class FakeContext {
    state = state;
    currentTime = 0;
    sampleRate = 8000;
    destination = {};
    resume = vi.fn(() => Promise.resolve());
    decodeAudioData = vi.fn(() => Promise.resolve({ duration: 48 }));
    createGain() { return { gain: param(), connect: (n: unknown) => n }; }
    createDynamicsCompressor() { return { connect: (n: unknown) => n }; }
    createOscillator() { created.oscillators++; return { ...node(), type: "sine", frequency: param() }; }
    createBiquadFilter() { return { ...node(), type: "lowpass", frequency: param(), Q: { value: 0 } }; }
    createBuffer(_c: number, length: number) { return { getChannelData: () => new Float32Array(length) }; }
    createBufferSource() { created.noises++; return { ...node(), buffer: null }; }
  }
  Object.defineProperty(window, "AudioContext", { configurable: true, writable: true, value: FakeContext });
  return created;
}

async function load() {
  vi.resetModules();
  const sfx = await import("@/lib/sound/sfx");
  const store = await import("@/stores/soundStore");
  return { ...sfx, ...store };
}

describe("playSfx", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("소리가 허락된 상태에서는 소리를 만든다", async () => {
    const created = installFakeAudio("running");
    const { playSfx } = await load();
    playSfx("correct");
    expect(created.oscillators).toBe(3);
  });

  it("꺼 두었으면 아무 소리도 만들지 않는다", async () => {
    const created = installFakeAudio("running");
    const { playSfx, useSoundStore } = await load();
    useSoundStore.getState().setMuted(true);
    playSfx("correct");
    expect(created.oscillators).toBe(0);
  });

  it("끈 설정은 다음 방문에도 유지된다", async () => {
    const created = installFakeAudio("running");
    window.localStorage.setItem("mappin:sfx:muted", "1");
    const { playSfx } = await load();
    playSfx("stamp");
    expect(created.oscillators + created.noises).toBe(0);
  });

  it("마이크가 듣는 동안에는 소리를 내지 않는다", async () => {
    const created = installFakeAudio("running");
    const { playSfx, setMicBusy } = await load();
    setMicBusy(true);
    playSfx("click");
    expect(created.oscillators).toBe(0);
    setMicBusy(false);
    playSfx("click");
    expect(created.oscillators).toBe(1);
  });

  it("브라우저가 아직 소리를 막고 있으면 건너뛴다", async () => {
    const created = installFakeAudio("suspended");
    const { playSfx } = await load();
    playSfx("wrong");
    expect(created.oscillators).toBe(0);
  });
});

describe("연필 소리", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) })));
  });

  it("틀면 이어 붙여 소리를 내고, 멈추면 끝낸다", async () => {
    const created = installFakeAudio("running");
    const { startPencil, stopPencil } = await load();
    startPencil();
    await vi.waitFor(() => expect(created.noises).toBe(1));
    stopPencil();
    startPencil();
    await vi.waitFor(() => expect(created.noises).toBe(2));
  });

  it("꺼 두었으면 파일도 불러오지 않는다", async () => {
    const created = installFakeAudio("running");
    const { startPencil, useSoundStore } = await load();
    useSoundStore.getState().setMuted(true);
    startPencil();
    await Promise.resolve();
    expect(created.noises).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("불러오는 사이에 멈췄으면 소리를 내지 않는다", async () => {
    const created = installFakeAudio("running");
    const { startPencil, stopPencil } = await load();
    startPencil();
    stopPencil();
    await new Promise((r) => setTimeout(r, 10));
    expect(created.noises).toBe(0);
  });
});

describe("파일 효과음", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) })));
  });

  it("파일을 불러오기 전에는 합성 소리로, 불러온 뒤에는 파일로 낸다", async () => {
    const created = installFakeAudio("running");
    const { playSfx } = await load();
    playSfx("click");
    expect(created.oscillators).toBe(1);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 10));
    playSfx("click");
    expect(created.oscillators).toBe(1);
    expect(created.noises).toBe(1);
  });

  it("파일을 못 불러와도 합성 소리가 난다", async () => {
    const created = installFakeAudio("running");
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    const { playSfx } = await load();
    playSfx("wrong");
    await new Promise((r) => setTimeout(r, 10));
    playSfx("wrong");
    expect(created.oscillators).toBeGreaterThan(1);
  });
});
