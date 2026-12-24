"use client";

import { useEffect, useRef } from "react";

export type ChatMessage = {
  id: string;
  speaker: "teacher" | "student";
  text: string;
};

type ChatLogProps = {
  messages: ChatMessage[];
  /** true면 남는 높이를 모두 채운다(확인 문제의 학생 패널). 기본은 최대 높이 제한 */
  fill?: boolean;
};

// 학생 패널의 대화창 (시안 C5). 학생의 말은 하늘색 말풍선이 왼쪽, 선생님(나)의 말은 초록 말풍선이 오른쪽.
export function ChatLog({ messages, fill = false }: ChatLogProps) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  if (messages.length === 0 && !fill) return null;

  return (
    <div
      className={`flex flex-col gap-2 overflow-y-auto rounded-[14px] bg-paper p-3 ${fill ? "min-h-0 flex-1" : "max-h-40"}`}
    >
      {messages.map((msg) => (
        <div
          key={msg.id}
          className={`max-w-[85%] rounded-2xl px-4 py-3 text-base ${
            msg.speaker === "teacher" ? "self-end bg-leaf text-paper" : "self-start bg-sky text-ink"
          }`}
        >
          {msg.text}
        </div>
      ))}
      <div ref={endRef} />
    </div>
  );
}
