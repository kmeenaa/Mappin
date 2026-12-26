"use client";

import type { ReactNode } from "react";
import type { Board } from "@/lib/types";
import { BoardCanvas } from "@/components/board/BoardCanvas";
import { ChatLog, type ChatMessage } from "@/components/session/ChatLog";
import { StudentWorld } from "@/components/world/StudentWorld";

// 학생이 앉는 자리. 하늘색 꽃무늬 칸 안쪽에 앉는다.
const SEAT = { x: 828, y: 282 };

type ReviewPanelProps = {
  messages: ChatMessage[];
  /** 학생 자리에 대신 보여 줄 판서(판서 보기는 바깥의 버튼이 켠다) */
  board?: Board | null;
  showBoard: boolean;
  action: "sit-idle" | "sit-listen";
  /** 대화창 아래 입력 부품(말하기, 글로 쓰기) */
  children?: ReactNode;
};

// 다시 설명하기(D4)의 오른쪽 학생 패널 (Figma 8:195). 위에 학생(또는 판서), 대화창, 아래 입력.
export function ReviewPanel({ messages, board, showBoard, action, children }: ReviewPanelProps) {
  return (
    <>
      <div className="absolute top-[77px] left-[648px] flex h-[598px] w-[360px] flex-col gap-3 rounded-[28px] border-2 border-wood-light bg-cream p-4 shadow-[0px_12px_24px_0px_#4a33263d]">
        <div className="relative h-[220px] w-[328px] shrink-0 overflow-hidden rounded-2xl bg-sky">
          {!showBoard ? (
            <div
              aria-hidden
              className="absolute inset-0"
              style={{ backgroundImage: "url(/images/bg-flowers-sky.svg)", backgroundSize: "170px 170px", backgroundRepeat: "repeat" }}
            />
          ) : null}
          {showBoard && board ? (
            <div className="absolute inset-0 bg-board">
              <BoardCanvas
                board={board}
                mode="move"
                groupSelection={[]}
                linkFrom={null}
                onCardTap={() => {}}
                onCardMove={() => {}}
                onGroupSelectionChange={() => {}}
                onLinkCardTap={() => {}}
                onLinkTap={() => {}}
                readOnly
              />
            </div>
          ) : null}
        </div>

        <ChatLog messages={messages} fill />

        {children ? <div className="shrink-0">{children}</div> : null}
      </div>

      {/* 판서를 닫아 둔 동안에만 3D 학생이 앉아 있다 */}
      {!showBoard ? <StudentWorld feet={SEAT} scale={0.5} action={action} /> : null}
    </>
  );
}
