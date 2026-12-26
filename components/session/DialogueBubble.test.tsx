import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DialogueBubble, type DialogueMessage } from "@/components/session/DialogueBubble";
import { installMicrophone, removeMicrophone } from "@/components/session/fakeMicrophone";
import { api } from "@/lib/api";

afterEach(() => {
  removeMicrophone();
  vi.restoreAllMocks();
});

const student: DialogueMessage = { id: "s1", speaker: "student", text: "선생님, 칠판 보면서 알려주세요!" };
const teacher: DialogueMessage = { id: "t1", speaker: "teacher", text: "입에서 씹어요" };

function renderBubble(message: DialogueMessage, extra: Partial<React.ComponentProps<typeof DialogueBubble>> = {}) {
  return render(<DialogueBubble message={message} teacherTag="별빛" studentTag="학생" {...extra} />);
}

describe("DialogueBubble", () => {
  it("shows the speaker tag: the child's nickname for the teacher, 학생 for the student", () => {
    const { unmount } = renderBubble(student);
    expect(screen.getByText("학생")).toBeInTheDocument();
    unmount();
    renderBubble(teacher);
    expect(screen.getByText("별빛")).toBeInTheDocument();
  });

  it("is view-only without input: no write hint and no mic", async () => {
    renderBubble(student);
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(screen.queryByRole("button", { name: "여기를 눌러 글로 써 보세요" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "말하기" })).not.toBeInTheDocument();
  });

  it("lets the child write inside the bubble and sends with Enter as typed text", async () => {
    const onConfirmed = vi.fn();
    renderBubble(student, { input: { sessionId: "21", wordHints: [], voiceAllowed: false, onConfirmed } });

    await userEvent.click(await screen.findByRole("button", { name: "여기를 눌러 글로 써 보세요" }));
    // 글로 쓰는 동안 이름표는 아이의 별명이다
    expect(screen.getByText("별빛")).toBeInTheDocument();

    const box = screen.getByPlaceholderText("여기에 설명을 써보세요");
    await userEvent.type(box, "뿌리가 물을 흡수해요{Enter}");
    expect(onConfirmed).toHaveBeenCalledWith({
      rawText: "뿌리가 물을 흡수해요",
      correctedText: "뿌리가 물을 흡수해요",
      confirmedText: "뿌리가 물을 흡수해요",
      input: "text",
    });
  });

  it("does not send empty text, and Shift+Enter makes a new line instead of sending", async () => {
    const onConfirmed = vi.fn();
    renderBubble(student, { input: { sessionId: "21", wordHints: [], voiceAllowed: false, onConfirmed } });
    await userEvent.click(await screen.findByRole("button", { name: "여기를 눌러 글로 써 보세요" }));
    const box = screen.getByPlaceholderText("여기에 설명을 써보세요");

    await userEvent.type(box, "{Enter}");
    expect(onConfirmed).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "다 썼어요" })).toBeDisabled();

    await userEvent.type(box, "가{Shift>}{Enter}{/Shift}나");
    expect(onConfirmed).not.toHaveBeenCalled();
    expect(box).toHaveValue("가\n나");
  });

  it("shows the edit pencil only on the child's own line, after it finished appearing", async () => {
    const onEdit = vi.fn();
    const { unmount } = renderBubble(student, { onEdit, editLabel: "말한 내용 고치기" });
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(screen.queryByRole("button", { name: "말한 내용 고치기" })).not.toBeInTheDocument();
    unmount();

    renderBubble(teacher, { onEdit, editLabel: "말한 내용 고치기" });
    await userEvent.click(await screen.findByRole("button", { name: "말한 내용 고치기" }));
    expect(onEdit).toHaveBeenCalledWith(teacher);
  });

  it("speaks through the mic icon, confirms the recognized text with the check button", async () => {
    installMicrophone();
    vi.spyOn(api, "transcribe").mockResolvedValue({
      rawText: "자근창자가 중요해요",
      text: "작은창자가 중요해요",
      changes: [{ original: "자근창자", corrected: "작은창자", start: 0, end: 4 }],
    });
    const onConfirmed = vi.fn();
    renderBubble(student, { input: { sessionId: "21", wordHints: ["작은창자"], voiceAllowed: true, onConfirmed } });

    await userEvent.click(await screen.findByRole("button", { name: "말하기" }));
    await userEvent.click(await screen.findByRole("button", { name: "그만 말하기" }));

    expect(await screen.findByText("이렇게 말했어요")).toBeInTheDocument();
    expect(screen.getByDisplayValue(/작은창자/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "맞아요" }));
    expect(onConfirmed).toHaveBeenCalledOnce();
    const call = onConfirmed.mock.calls[0][0];
    expect(call.input).toBe("voice");
    expect(call.confirmedText).toContain("작은창자");
  });

  it("keeps the mic icon after the child has spoken, so they can add more", async () => {
    installMicrophone();
    renderBubble(teacher, { input: { sessionId: "21", wordHints: [], voiceAllowed: true, onConfirmed: vi.fn() } });
    expect(await screen.findByRole("button", { name: "말하기" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "여기를 눌러 글로 써 보세요" })).toBeInTheDocument();
  });
});
