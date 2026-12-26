import { vi } from "vitest";

// 테스트용 마이크. 녹음하면 조각 번호만큼 긴 소리를 만든다.
export function installMicrophone({ denied = false } = {}) {
  const track = { stop: vi.fn() };
  const recorders: FakeRecorder[] = [];

  class FakeRecorder {
    state = "inactive";
    mimeType = "audio/webm";
    ondataavailable: ((event: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    private part = recorders.push(this);
    start() {
      this.state = "recording";
    }
    stop() {
      this.state = "inactive";
      this.ondataavailable?.({ data: new Blob(["a".repeat(this.part)]) });
      this.onstop?.();
    }
  }

  const getUserMedia = vi.fn(async () => {
    if (denied) throw new DOMException("denied", "NotAllowedError");
    return { getTracks: () => [track] };
  });
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
  return { track, recorders, getUserMedia };
}

export function removeMicrophone() {
  vi.unstubAllGlobals();
  // @ts-expect-error -- 테스트 전용 전역 정리
  delete navigator.mediaDevices;
}
