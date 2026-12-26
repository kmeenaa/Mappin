import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MicInput } from "@/components/session/MicInput";
import { installMicrophone, removeMicrophone } from "@/components/session/fakeMicrophone";
import { api } from "@/lib/api";

afterEach(() => {
  removeMicrophone();
  vi.restoreAllMocks();
});

describe("MicInput", () => {
  it("shows the text box directly when voice is not allowed", () => {
    render(<MicInput sessionId="21" wordHints={[]} voiceAllowed={false} onConfirmed={vi.fn()} />);
    expect(screen.getByPlaceholderText("여기에 설명을 써보세요")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "말하기" })).not.toBeInTheDocument();
  });

  it("confirms typed text and calls onConfirmed with input: text", async () => {
    const onConfirmed = vi.fn();
    render(<MicInput sessionId="21" wordHints={[]} voiceAllowed={false} onConfirmed={onConfirmed} />);
    await userEvent.type(screen.getByPlaceholderText("여기에 설명을 써보세요"), "뿌리가 물을 흡수해요");
    await userEvent.click(screen.getByRole("button", { name: "다 썼어요" }));
    expect(onConfirmed).toHaveBeenCalledWith({
      rawText: "뿌리가 물을 흡수해요",
      correctedText: "뿌리가 물을 흡수해요",
      confirmedText: "뿌리가 물을 흡수해요",
      input: "text",
    });
  });

  it("답이 올 때까지 다시 보낼 수 없다", async () => {
    let finish = () => {};
    const onConfirmed = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(<MicInput sessionId="21" wordHints={[]} voiceAllowed={false} onConfirmed={onConfirmed} />);
    await userEvent.type(screen.getByPlaceholderText("여기에 설명을 써보세요"), "뿌리가 물을 흡수해요");
    await userEvent.click(screen.getByRole("button", { name: "다 썼어요" }));
    expect(screen.getByRole("status")).toHaveTextContent("생각하고 있어요");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    await act(async () => finish());
    expect(screen.getByPlaceholderText("여기에 설명을 써보세요")).toHaveValue("");
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });

  it("화면이 바뀌기 전에 연달아 눌러도 한 번만 보낸다", async () => {
    const onConfirmed = vi.fn(() => new Promise<void>(() => {}));
    render(<MicInput sessionId="21" wordHints={[]} voiceAllowed={false} onConfirmed={onConfirmed} />);
    await userEvent.type(screen.getByPlaceholderText("여기에 설명을 써보세요"), "뿌리가 물을 흡수해요");
    const button = screen.getByRole("button", { name: "다 썼어요" });
    act(() => {
      button.click();
      button.click();
    });
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });

  it("보내지 못하면 쓴 글을 되돌려 준다", async () => {
    const onConfirmed = vi.fn().mockRejectedValue(new Error("연결 실패"));
    render(<MicInput sessionId="21" wordHints={[]} voiceAllowed={false} onConfirmed={onConfirmed} />);
    await userEvent.type(screen.getByPlaceholderText("여기에 설명을 써보세요"), "뿌리가 물을 흡수해요");
    await userEvent.click(screen.getByRole("button", { name: "다 썼어요" }));
    expect(await screen.findByDisplayValue("뿌리가 물을 흡수해요")).toBeInTheDocument();
    expect(screen.getByText("설명을 보내지 못했어요. 다시 보내 주세요")).toBeInTheDocument();
  });

  it("offers speak-or-write when voice is allowed and the browser supports it", () => {
    installMicrophone();
    render(<MicInput sessionId="21" wordHints={[]} voiceAllowed onConfirmed={vi.fn()} />);
    expect(screen.getByRole("button", { name: "말하기" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "글로 쓰기" })).toBeInTheDocument();
  });

  async function speak() {
    await userEvent.click(screen.getByRole("button", { name: "말하기" }));
    await userEvent.click(await screen.findByRole("button", { name: "그만 말하기" }));
  }

  it("녹음을 서버에 보내고, 받아 적은 글을 확인받은 뒤 전달한다", async () => {
    const { track } = installMicrophone();
    const transcribe = vi.spyOn(api, "transcribe").mockResolvedValue({
      rawText: "벼가 벼를 당겨요",
      text: "뼈가 뼈를 당겨요",
      changes: [
        { original: "벼", corrected: "뼈", start: 0, end: 1 },
        { original: "벼", corrected: "뼈", start: 3, end: 4 },
      ],
    });
    const onConfirmed = vi.fn();
    render(<MicInput sessionId="21" wordHints={["뼈"]} voiceAllowed onConfirmed={onConfirmed} />);
    await speak();

    const box = await screen.findByDisplayValue("뼈가 뼈를 당겨요");
    expect(transcribe).toHaveBeenCalledOnce();
    expect(transcribe.mock.calls[0][0]).toMatchObject({ sessionId: "21", words: ["뼈"] });
    expect(track.stop).toHaveBeenCalled(); // 다 말하면 마이크를 끈다
    expect(onConfirmed).not.toHaveBeenCalled();

    // 앞에 글을 더 쓴 뒤에 두 번째 "뼈"를 되돌려도 그 자리만 바뀐다
    await userEvent.type(box, "팔의 ", { initialSelectionStart: 0, initialSelectionEnd: 0 });
    await userEvent.click(screen.getAllByRole("button", { name: /되돌리기/ })[1]);
    expect(box).toHaveValue("팔의 뼈가 벼를 당겨요");
    expect(screen.getAllByRole("button", { name: /되돌리기/ })).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "맞아요" }));
    expect(onConfirmed).toHaveBeenCalledExactlyOnceWith({
      rawText: "벼가 벼를 당겨요",
      correctedText: "뼈가 뼈를 당겨요",
      confirmedText: "팔의 뼈가 벼를 당겨요",
      input: "voice",
    });
  });

  it("실패하면 서버가 알려준 이유를 보여주고, 두 번 실패하면 글 입력을 먼저 보여준다", async () => {
    installMicrophone();
    vi.spyOn(api, "transcribe")
      .mockRejectedValueOnce(new Error("말을 글로 바꾸지 못했어요."))
      .mockResolvedValueOnce({ rawText: "", text: "", changes: [] });
    render(<MicInput sessionId="21" wordHints={[]} voiceAllowed onConfirmed={vi.fn()} />);
    await speak();
    expect(await screen.findByText("말을 글로 바꾸지 못했어요.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "다시 말하기" }));
    await userEvent.click(await screen.findByRole("button", { name: "그만 말하기" }));
    expect(await screen.findByPlaceholderText("여기에 설명을 써보세요")).toBeInTheDocument();
  });

  it("아무 말도 안 들렸으면 다시 말하게 한다", async () => {
    installMicrophone();
    vi.spyOn(api, "transcribe").mockResolvedValue({ rawText: "", text: "", changes: [] });
    render(<MicInput sessionId="21" wordHints={[]} voiceAllowed onConfirmed={vi.fn()} />);
    await speak();
    expect(await screen.findByText("소리를 알아듣지 못했어요")).toBeInTheDocument();
  });

  it("마이크를 허락하지 않으면 글 입력을 보여준다", async () => {
    installMicrophone({ denied: true });
    render(<MicInput sessionId="21" wordHints={[]} voiceAllowed onConfirmed={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "말하기" }));
    expect(await screen.findByPlaceholderText("여기에 설명을 써보세요")).toBeInTheDocument();
  });

  it("60초가 넘으면 나눠 녹음하고 차례대로 잇는다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { recorders } = installMicrophone();
      vi.spyOn(api, "transcribe").mockImplementation(async ({ audio }) => {
        const text = `조각${audio.size}`;
        return { rawText: text, text, changes: [] };
      });
      render(<MicInput sessionId="21" wordHints={[]} voiceAllowed onConfirmed={vi.fn()} />);
      await userEvent.click(screen.getByRole("button", { name: "말하기" }));
      await screen.findByRole("button", { name: "그만 말하기" });
      act(() => void vi.advanceTimersByTime(60_000));
      expect(recorders.map((r) => r.state)).toEqual(["inactive", "recording"]);
      await userEvent.click(screen.getByRole("button", { name: "그만 말하기" }));
      expect(await screen.findByDisplayValue("조각1 조각2")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("말하는 중에 화면을 떠나면 마이크를 끄고 서버에 보내지 않는다", async () => {
    const { track } = installMicrophone();
    const transcribe = vi.spyOn(api, "transcribe");
    const { unmount } = render(<MicInput sessionId="21" wordHints={[]} voiceAllowed onConfirmed={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "말하기" }));
    await screen.findByRole("button", { name: "그만 말하기" });
    unmount();
    expect(track.stop).toHaveBeenCalled();
    expect(transcribe).not.toHaveBeenCalled();
  });
});
