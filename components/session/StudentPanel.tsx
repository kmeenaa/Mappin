"use client";

import { useState } from "react";
import type { Board } from "@/lib/types";
import { copy } from "@/content/copy";
import { BoardCanvas } from "@/components/board/BoardCanvas";

type StudentAction = "sit-idle" | "sit-listen" | "nod" | "tilt" | "sit-write" | "think" | "sit-raise" | "wave";

type StudentPanelProps = {
  action?: StudentAction;
  showBoardButton?: boolean;
  board?: Board | null;
  children?: React.ReactNode;
};

export function StudentPanel({ action = "sit-idle", showBoardButton = false, board, children }: StudentPanelProps) {
  const [showBoard, setShowBoard] = useState(false);

  return (
    <div className="flex h-full flex-col">
      {/* 3D 학생 영역 — 기본 도형 placeholder */}
      {showBoard && board ? (
        <div className="relative flex-1 overflow-hidden rounded-2xl border border-cream bg-chalk">
          <button
            type="button"
            onClick={() => setShowBoard(false)}
            className="absolute right-2 top-2 z-10 rounded-full bg-paper/90 px-3 py-1 text-sm text-ink shadow backdrop-blur"
          >
            닫기
          </button>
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
        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-2xl bg-sky/30">
          {/* 기본 도형 학생 placeholder — 모델이 준비되면 3D로 교체 */}
          <div className="flex h-28 w-24 items-center justify-center rounded-2xl bg-wood-light/60 shadow-inner">
            <span className="text-4xl" aria-hidden>🐻</span>
          </div>
          <p className="text-xs text-ink-soft">{actionLabel(action)}</p>
          {showBoardButton && board ? (
            <button
              type="button"
              onClick={() => setShowBoard(true)}
              className="mt-1 rounded-full border border-wood-light bg-paper px-3 py-1 text-sm text-ink shadow-sm"
            >
              {copy.explain.editBoard.replace("고치기", "보기")}
            </button>
          ) : null}
        </div>
      )}

      {/* 하단: 대화창 + 입력 등 (children으로 받음) */}
      {children ? <div className="mt-2 flex flex-col gap-2">{children}</div> : null}
    </div>
  );
}

function actionLabel(action: StudentAction): string {
  const labels: Record<StudentAction, string> = {
    "sit-idle": "앉아 있어요",
    "sit-listen": "듣고 있어요",
    "nod": "끄덕이고 있어요",
    "tilt": "고개를 갸우뚱해요",
    "sit-write": "쓰고 있어요",
    "think": "생각하고 있어요",
    "sit-raise": "손을 들었어요",
    "wave": "손을 흔들어요",
  };
  return labels[action];
}
