"use client";

import type { ReactNode } from "react";
import { copy } from "@/content/copy";
import type { Board } from "@/lib/types";
import { BoardCanvas } from "@/components/board/BoardCanvas";
import { ChatLog, type ChatMessage } from "@/components/session/ChatLog";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { StudentWorld } from "@/components/world/StudentWorld";

// 학생이 앉는 자리. 하늘색 칸 안쪽 바닥(나무 띠) 위에 앉는다.
const SEAT = { x: 828, y: 282 };

type ReviewPanelProps = {
  messages: ChatMessage[];
  /** 판서 보기 버튼을 둘 판서. 없으면 버튼도 없다 */
  board?: Board | null;
  showBoard: boolean;
  onToggleBoard: () => void;
  action: "sit-idle" | "sit-listen";
  /** 대화창 아래 입력 부품(말하기, 글로 쓰기) */
  children?: ReactNode;
};

// 다시 설명하기(D4)의 오른쪽 학생 패널 (Figma 8:195). 위에 학생(또는 판서), 가운데 판서 보기, 대화창, 아래 입력.
export function ReviewPanel({ messages, board, showBoard, onToggleBoard, action, children }: ReviewPanelProps) {
  return (
    <>
      <div className="absolute top-[77px] left-[648px] flex h-[598px] w-[360px] flex-col gap-3 rounded-[28px] border-2 border-wood-light bg-cream p-4 shadow-[0px_12px_24px_0px_#4a33263d]">
        <div className="relative h-[220px] w-[328px] shrink-0 overflow-hidden rounded-2xl bg-sky">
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
          ) : (
            <div aria-hidden className="absolute inset-x-0 bottom-0 h-11 bg-wood-light" />
          )}
        </div>

        {board ? (
          <div className="shrink-0">
            <Button variant="secondary" className="h-[59px]" onClick={onToggleBoard}>
              <Icon name="eye" className="mr-2" />
              {showBoard ? copy.quiz.reteach.closeBoard : copy.quiz.reteach.viewBoard}
            </Button>
          </div>
        ) : null}

        <ChatLog messages={messages} fill />

        {children ? <div className="shrink-0">{children}</div> : null}
      </div>

      {/* 판서를 닫아 둔 동안에만 3D 학생이 앉아 있다 */}
      {!showBoard ? <StudentWorld feet={SEAT} scale={0.5} action={action} /> : null}
    </>
  );
}
