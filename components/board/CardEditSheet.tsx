"use client";

import { useState } from "react";
import type { Card } from "@/lib/types";
import { copy } from "@/content/copy";
import { Sheet } from "@/components/ui/Sheet";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

type CardEditSheetProps = {
  card: Card | null;
  onClose: () => void;
  onSaveText: (text: string) => void;
  onDelete: () => void;
  /** 메모칸을 보여줄지. C2의 카드 누르기에서만 쓴다 (24자, docs/screens.md B5). */
  showMemo?: boolean;
  onSaveMemo?: (memo: string) => void;
  /** "칠판에서 빼기" 버튼. C2에서만 쓴다. */
  onRemoveFromBoard?: () => void;
};

// 카드를 눌러 글자를 고치거나, 메모를 붙이거나, 지울 수 있다 (docs/screens.md B5, C2 "카드 누르기").
export function CardEditSheet({
  card,
  onClose,
  onSaveText,
  onDelete,
  showMemo = false,
  onSaveMemo,
  onRemoveFromBoard,
}: CardEditSheetProps) {
  // 호출하는 쪽에서 key={card?.id}를 주면 카드가 바뀔 때마다 아래 초기값으로 다시 마운트된다.
  const [text, setText] = useState(card?.text ?? "");
  const [memo, setMemo] = useState(card?.memo ?? "");

  if (!card) return null;

  function handleSave() {
    const trimmed = text.trim();
    if (trimmed && trimmed !== card!.text) onSaveText(trimmed);
    if (showMemo && memo !== card!.memo) onSaveMemo?.(memo.slice(0, 24));
    onClose();
  }

  return (
    <Sheet title={copy.board.cardEditTextLabel} open={Boolean(card)} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <Input
          label={copy.board.cardEditTextLabel}
          value={text}
          maxLength={12}
          onChange={(event) => setText(event.target.value)}
        />
        {showMemo ? (
          <Input
            label={copy.board.cardMemoLabel}
            placeholder={copy.board.cardMemoPlaceholder}
            value={memo}
            maxLength={24}
            onChange={(event) => setMemo(event.target.value)}
          />
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          {onRemoveFromBoard ? (
            <Button
              variant="secondary"
              onClick={() => {
                onRemoveFromBoard();
                onClose();
              }}
            >
              {copy.board.cardRemoveFromBoard}
            </Button>
          ) : null}
          <Button
            variant="secondary"
            onClick={() => {
              onDelete();
              onClose();
            }}
          >
            {copy.board.cardDelete}
          </Button>
          <Button onClick={handleSave}>{copy.board.cardSave}</Button>
        </div>
      </div>
    </Sheet>
  );
}
