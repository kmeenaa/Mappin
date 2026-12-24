"use client";

import { useRef, type ReactNode } from "react";
import type { Board } from "@/lib/types";
import { BoardCanvas, type BoardCanvasHandle } from "@/components/board/BoardCanvas";

type ReadOnlyBoardFrameProps = {
  board: Board;
  /** 질문받기(C4)에서 노란 점선으로 강조할 선 */
  highlightLineId?: string | null;
  /** 칠판 위에 얹는 알약(예: "고칠 수 없는 판서", "질문 1/2"). 도화지 좌표로 놓는다 */
  children?: ReactNode;
};

const noop = () => {};

// 설명하기(C3), 질문받기(C4)의 왼쪽 칠판. 보기만 하고 고칠 수 없다.
export function ReadOnlyBoardFrame({ board, highlightLineId = null, children }: ReadOnlyBoardFrameProps) {
  const canvasRef = useRef<BoardCanvasHandle>(null);

  return (
    <>
      <div className="absolute top-[70px] left-3.5 h-[494px] w-[624px] rounded-[34px] bg-wood drop-shadow-[0px_14px_14px_#4a33264d]">
        <div className="absolute top-1.5 left-1.5 h-[462px] w-[612px] rounded-[30px] bg-wood-light" />
        <div className="absolute top-3 left-3 h-[450px] w-[600px] overflow-hidden rounded-[24px] bg-board">
          <BoardCanvas
            ref={canvasRef}
            board={board}
            mode="move"
            groupSelection={[]}
            linkFrom={null}
            onCardTap={noop}
            onCardMove={noop}
            onGroupSelectionChange={noop}
            onLinkCardTap={noop}
            onLinkTap={noop}
            highlightLineId={highlightLineId}
            readOnly
          />
        </div>
        <div className="pointer-events-none absolute top-[466px] left-10 h-[18px] w-[544px] rounded-[9px] bg-wood-dark" aria-hidden />
        {[
          { left: 71, top: 458, color: "bg-chalk", rotate: "rotate-3" },
          { left: 112, top: 456, color: "bg-chalk-yellow", rotate: "-rotate-[4deg]" },
          { left: 151, top: 458, color: "bg-chalk-pink", rotate: "rotate-3" },
        ].map((chalk) => (
          <div key={chalk.left} className="pointer-events-none absolute" style={{ left: chalk.left, top: chalk.top }} aria-hidden>
            <div className={`h-[11px] w-[30px] rounded-md ${chalk.color} ${chalk.rotate}`} />
          </div>
        ))}
        <div className="pointer-events-none absolute top-[452px] left-[524px] h-[22px] w-[58px] overflow-hidden rounded-lg bg-wood-light" aria-hidden>
          <div className="absolute top-3.5 left-0 h-2 w-[58px] rounded bg-ink opacity-60" />
        </div>
      </div>
      {children}
    </>
  );
}
