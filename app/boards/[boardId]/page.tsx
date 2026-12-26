"use client";

import { use, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { Icon } from "@/components/ui/Icon";
import type { LessonPublic, Session } from "@/lib/types";
import { lessonShortTitle } from "@/lib/rules/planView";
import { placedBoard } from "@/lib/rules/placedBoard";
import { BoardCanvas, type BoardCanvasHandle } from "@/components/board/BoardCanvas";
import { Button } from "@/components/ui/Button";

// B3. 지난 판서 보기 (docs/screens.md B3). 보기만 가능하고, 확대/축소/이동만 쓸 수 있다.
export default function BoardDetailPage({ params }: { params: Promise<{ boardId: string }> }) {
  const { boardId: sessionId } = use(params);
  const router = useRouter();

  const [session, setSession] = useState<Session | null>(null);
  const [lesson, setLesson] = useState<LessonPublic | null>(null);
  const canvasRef = useRef<BoardCanvasHandle>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [found, lessons] = await Promise.all([api.getSession(sessionId), api.getLessons()]);
      if (cancelled) return;
      setSession(found);
      setLesson(lessons.find((l) => l.id === found.lessonId) ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const board = useMemo(() => (session ? placedBoard(session.board) : null), [session]);

  if (!session || !board) return null;

  return (
    <main className="flex h-dvh flex-col">
      <div className="flex items-center justify-between border-b border-cream bg-paper p-3">
        <div>
          <p className="text-sm text-ink-soft">{session.finishedAt?.slice(0, 10)}</p>
          <h1 className="font-display text-lg text-ink">{lessonShortTitle(lesson?.title ?? "")}</h1>
        </div>
        <Button variant="secondary" onClick={() => router.push("/boards")}>
          <Icon name="arrow-left" className="mr-1.5" />
          {copy.boards.backToList}
        </Button>
      </div>

      {/* 선, 상자 테두리, 화살표가 분필색(흰색)이라 칠판색 바탕 위에서만 보인다 */}
      <div className="min-h-0 flex-1 bg-board">
        <BoardCanvas
          ref={canvasRef}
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

      <div className="flex items-center justify-end gap-2 border-t border-cream bg-paper p-2">
        <Button variant="secondary" onClick={() => canvasRef.current?.zoomOut()}>
          {copy.board.tools.zoomOut}
        </Button>
        <Button variant="secondary" onClick={() => canvasRef.current?.resetZoom()}>
          {copy.board.tools.zoomReset}
        </Button>
        <Button variant="secondary" onClick={() => canvasRef.current?.zoomIn()}>
          {copy.board.tools.zoomIn}
        </Button>
        <Button variant="secondary" onClick={() => canvasRef.current?.fitView()}>
          {copy.board.tools.fitView}
        </Button>
      </div>
    </main>
  );
}
