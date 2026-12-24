import type { ReactNode } from "react";

type SheetProps = {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
};

// 가입, 보호자 확인, 카드 고치기 등에서 쓸 공통 바텀시트/모달.
export function Sheet({ title, open, onClose, children }: SheetProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        className="w-full max-w-md rounded-t-2xl bg-paper p-6 shadow-lg sm:rounded-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="sheet-title" className="font-display text-xl text-ink">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="min-h-11 min-w-11 rounded-full text-xl text-ink-soft hover:bg-cream"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
