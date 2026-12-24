import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MicInput } from "@/components/session/MicInput";

type Listener = (...args: unknown[]) => void;

class FakeSpeechRecognition {
  lang = "";
  continuous = false;
  interimResults = false;
  onstart: Listener | null = null;
  onerror: Listener | null = null;
  onresult: Listener | null = null;
  onend: Listener | null = null;
  static instances: FakeSpeechRecognition[] = [];

  constructor() {
    FakeSpeechRecognition.instances.push(this);
  }

  start() {
    this.onstart?.();
  }

  stopCalls = 0;
  /** true면 stop()을 불러도 브라우저가 끝났다는 신호(onend)를 주지 않는다. */
  silentStop = false;

  stop() {
    this.stopCalls += 1;
    if (!this.silentStop) this.onend?.();
  }
}

afterEach(() => {
  FakeSpeechRecognition.instances = [];
  // @ts-expect-error -- 테스트 전용 전역 정리
  delete window.SpeechRecognition;
});

describe("MicInput", () => {
  it("shows the text box directly when voice is not allowed", () => {
    render(<MicInput wordHints={[]} voiceAllowed={false} onConfirmed={vi.fn()} />);
    expect(screen.getByPlaceholderText("여기에 설명을 써보세요")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "말하기" })).not.toBeInTheDocument();
  });

  it("confirms typed text and calls onConfirmed with input: text", async () => {
    const onConfirmed = vi.fn();
    render(<MicInput wordHints={[]} voiceAllowed={false} onConfirmed={onConfirmed} />);
    await userEvent.type(screen.getByPlaceholderText("여기에 설명을 써보세요"), "뿌리가 물을 흡수해요");
    await userEvent.click(screen.getByRole("button", { name: "다 썼어요" }));
    expect(onConfirmed).toHaveBeenCalledWith({
      rawText: "뿌리가 물을 흡수해요",
      correctedText: "뿌리가 물을 흡수해요",
      confirmedText: "뿌리가 물을 흡수해요",
      input: "text",
    });
  });

  it("offers speak-or-write when voice is allowed and the browser supports it", () => {
    // @ts-expect-error -- 테스트에서 지원 브라우저를 흉내낸다
    window.SpeechRecognition = FakeSpeechRecognition;
    render(<MicInput wordHints={[]} voiceAllowed onConfirmed={vi.fn()} />);
    expect(screen.getByRole("button", { name: "말하기" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "글로 쓰기" })).toBeInTheDocument();
  });

  it("goes from speaking to a confirm step with corrected text, then confirms", async () => {
    // @ts-expect-error -- 테스트에서 지원 브라우저를 흉내낸다
    window.SpeechRecognition = FakeSpeechRecognition;
    const onConfirmed = vi.fn();
    render(<MicInput wordHints={["작은창자"]} voiceAllowed onConfirmed={onConfirmed} />);

    await userEvent.click(screen.getByRole("button", { name: "말하기" }));
    const recognition = FakeSpeechRecognition.instances[0];
    expect(screen.getByRole("button", { name: "그만 말하기" })).toBeInTheDocument();

    recognition.onresult?.({ results: [[{ transcript: "자근창자 가 중요해요" }]] });
    await userEvent.click(screen.getByRole("button", { name: "그만 말하기" }));

    expect(await screen.findByText("이렇게 말했어요")).toBeInTheDocument();
    expect(screen.getByDisplayValue(/작은창자/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "맞아요" }));
    expect(onConfirmed).toHaveBeenCalledOnce();
    const call = onConfirmed.mock.calls[0][0];
    expect(call.input).toBe("voice");
    expect(call.confirmedText).toContain("작은창자");
  });

  it("stops listening as soon as the stop button is pressed, even if nothing was recognized", async () => {
    // @ts-expect-error -- 테스트에서 지원 브라우저를 흉내낸다
    window.SpeechRecognition = FakeSpeechRecognition;
    render(<MicInput wordHints={[]} voiceAllowed onConfirmed={vi.fn()} />);

    await userEvent.click(screen.getByRole("button", { name: "말하기" }));
    await userEvent.click(screen.getByRole("button", { name: "그만 말하기" }));

    expect(FakeSpeechRecognition.instances[0].stopCalls).toBe(1);
    expect(screen.queryByRole("button", { name: "그만 말하기" })).not.toBeInTheDocument();
    expect(screen.getByText("소리를 알아듣지 못했어요")).toBeInTheDocument();
  });

  it("finishes by itself when the browser never reports the end after stop", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      // @ts-expect-error -- 테스트에서 지원 브라우저를 흉내낸다
      window.SpeechRecognition = FakeSpeechRecognition;
      render(<MicInput wordHints={[]} voiceAllowed onConfirmed={vi.fn()} />);

      await userEvent.click(screen.getByRole("button", { name: "말하기" }));
      const recognition = FakeSpeechRecognition.instances[0];
      recognition.silentStop = true;
      recognition.onresult?.({ results: [[{ transcript: "소화는 입에서 시작해요" }]] });
      await userEvent.click(screen.getByRole("button", { name: "그만 말하기" }));

      expect(screen.queryByRole("button", { name: "그만 말하기" })).not.toBeInTheDocument();
      await act(async () => {
        vi.advanceTimersByTime(1600);
      });
      expect(screen.getByText("이렇게 말했어요")).toBeInTheDocument();
      expect(screen.getByDisplayValue("소화는 입에서 시작해요")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
