"use client";

import { useMemo, type ReactNode } from "react";
import { copy } from "@/content/copy";
import type { TutorialLesson } from "@/lib/types";
import type { BoardMode } from "@/stores/boardStore";
import { BoardCanvas } from "@/components/board/BoardCanvas";
import { BoardFrame } from "@/components/board/BoardFrame";
import { Toolbar } from "@/components/board/Toolbar";
import { Icon } from "@/components/ui/Icon";
import { lineIdOf, toBoard, type TutorialLinkMode } from "@/lib/rules/tutorialBoard";

// 칠판에 지금 보이는 것. 장면 시간표가 이 값을 바꾼다.
export type BoardView = {
  cards: string[]; // 놓은 카드
  links: Record<number, TutorialLinkMode>;
  box: boolean;
  memo: boolean;
  /** 노란 점선으로 짚어 보여 줄 선(없으면 null). 교장선생님 도움(TU5), 판서 정리(TU7) */
  highlightLink: number | null;
  /** 도구 모음에서 켜진 도구 */
  mode: BoardMode;
  notice: boolean; // "선 위를 비우면…" 알림
};

type TutorialBoardProps = {
  lesson: TutorialLesson;
  view: BoardView;
  /** 오른쪽 자리: 카드 서랍 또는 판서 정리 */
  children: ReactNode;
};

const noop = () => {};

// 아래 대화창 자리를 남기려고 실제 판서 화면(C2, 20~1004 × 16~640)을 줄여서 놓는다(대화창과 겹치지 않게). 모양은 실제 화면과 같다.
const SCALE = 0.82;
const TRANSFORM = `translate(${(1024 - 984 * SCALE) / 2}px, 62px) scale(${SCALE}) translate(-20px, -16px)`;

// 튜토리얼 TU4~TU7의 판서 화면. 실제 판서 화면(C2)과 같은 칠판 틀, 칠판 그림, 도구 모음을 쓰고, 보기만 한다.
export function TutorialBoard({ lesson, view, children }: TutorialBoardProps) {
  const board = useMemo(() => toBoard(lesson.board, view), [lesson.board, view]);
  const highlightLineId = view.highlightLink === null ? null : lineIdOf(view.highlightLink);

  return (
    <div className="pointer-events-none absolute inset-0 z-10" style={{ transformOrigin: "0 0", transform: TRANSFORM }}>
      <div className="absolute left-[130px] top-4 z-20 rounded-full bg-leaf-dark px-[18px] py-2 text-[15px] whitespace-nowrap text-paper shadow-[0_4px_10px_rgba(74,51,38,0.15)]">
        {lesson.todayQuestion}
      </div>

      <BoardFrame>
        <BoardCanvas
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
          fixedView
        />
      </BoardFrame>

      <Toolbar mode={view.mode} onModeChange={noop} onUndo={noop} canUndo={false} onRedo={noop} canRedo={false} onFitView={noop} onZoomIn={noop} onZoomOut={noop} onZoomReset={noop} hideViewControls />

      {children}

      {view.notice ? (
        <p
          className="tutorial-motion absolute top-[590px] left-[150px] z-30 flex items-center gap-1.5 rounded-full bg-sun px-3.5 py-1.5 text-[14px] text-ink shadow-[0_4px_10px_rgba(74,51,38,0.15)]"
          style={{ animation: "tutorial-pop 0.45s both ease-out" }}
        >
          <Icon name="bulb" />
          {copy.tutorial.board.emptyLineNotice}
        </p>
      ) : null}
    </div>
  );
}
