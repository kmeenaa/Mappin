import type { BoardMode } from "@/stores/boardStore";
import { copy } from "@/content/copy";
import { Icon } from "@/components/ui/Icon";

type ToolbarProps = {
  mode: BoardMode;
  onModeChange: (mode: BoardMode) => void;
  onUndo: () => void;
  canUndo: boolean;
  onFitView: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  /** 튜토리얼처럼 자리가 좁을 때 아래쪽 전체 보기·확대·축소 줄을 감춘다 */
  hideViewControls?: boolean;
};

type ToolButton = { label: string; onClick: () => void; active?: boolean; disabled?: boolean };

// 칠판 왼쪽의 도구 모음과, 아래쪽의 전체 보기·확대·축소 (시안 C2).
// 카드를 놓는 일은 오른쪽 카드 서랍에서, 메모는 카드를 눌러 열리는 창에서 하므로 도구에는 없다.
export function Toolbar({ mode, onModeChange, onUndo, canUndo, onFitView, onZoomIn, onZoomOut, onZoomReset, hideViewControls = false }: ToolbarProps) {
  const tools: ToolButton[] = [
    { label: copy.board.tools.move, onClick: () => onModeChange("move"), active: mode === "move" },
    { label: copy.board.tools.group, onClick: () => onModeChange("group"), active: mode === "group" },
    { label: copy.board.tools.link, onClick: () => onModeChange("link"), active: mode === "link" },
    { label: copy.board.tools.erase, onClick: () => onModeChange("erase"), active: mode === "erase" },
    { label: copy.board.tools.undo, onClick: onUndo, disabled: !canUndo },
  ];

  const viewButton =
    "flex h-[55px] items-center justify-center rounded-[14px] bg-cream text-[18px] text-ink transition hover:brightness-95";

  return (
    <>
      <div className="absolute left-5 top-[120px] z-20 flex flex-col gap-1.5 rounded-[28px] border-2 border-wood-light bg-paper p-2 shadow-[0_6px_14px_rgba(74,51,38,0.18)]">
        {tools.map((tool) => (
          <button
            key={tool.label}
            type="button"
            onClick={tool.onClick}
            disabled={tool.disabled}
            className={`w-16 rounded-[10px] p-2.5 text-[15px] whitespace-nowrap transition ${
              tool.active ? "bg-leaf-dark text-paper" : tool.disabled ? "text-ink/40" : "text-ink hover:bg-cream"
            }`}
          >
            {tool.label}
          </button>
        ))}
      </div>

      {/* 아래 왼쪽: 전체 보기, 확대, 축소, 100% */}
      {hideViewControls ? null : <div className="absolute left-[120px] top-[688px] z-20 flex items-center gap-2">
        <button type="button" onClick={onFitView} className={`${viewButton} px-6`}>
          <Icon name="search" className="mr-2" />
          {copy.board.tools.fitView}
        </button>
        <button type="button" onClick={onZoomOut} aria-label={copy.board.tools.zoomOut} className={`${viewButton} w-[55px] text-[24px]`}>
          －
        </button>
        <button type="button" onClick={onZoomIn} aria-label={copy.board.tools.zoomIn} className={`${viewButton} w-[55px] text-[24px]`}>
          ＋
        </button>
        <button type="button" onClick={onZoomReset} className={`${viewButton} px-4 text-[16px]`}>
          {copy.board.tools.zoomReset}
        </button>
      </div>}
    </>
  );
}
