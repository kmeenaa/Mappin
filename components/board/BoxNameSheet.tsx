"use client";

import { useState } from "react";
import { copy } from "@/content/copy";
import { Sheet } from "@/components/ui/Sheet";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

type BoxNameSheetProps = {
  open: boolean;
  /** 이미 만든 상자의 이름을 고칠 때 현재 이름을 넘긴다. 새로 만들 때는 비워 둔다. */
  initialName?: string;
  onClose: () => void;
  onConfirm: (name: string) => void;
};

// 카드 둘레를 묶으면 상자 이름 입력칸이 열린다. 이미 만든 상자의 이름표를 누르면 같은 창으로 고친다 (14자, docs/screens.md B3).
// 호출하는 쪽에서 key를 바꿔 주면 열 때마다 initialName으로 다시 시작한다.
export function BoxNameSheet({ open, initialName = "", onClose, onConfirm }: BoxNameSheetProps) {
  const [name, setName] = useState(initialName);
  const editing = initialName !== "";

  return (
    <Sheet title={editing ? copy.board.boxRenameTitle : copy.board.groupNameLabel} open={open} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim().length === 0) return;
          onConfirm(name.trim());
        }}
      >
        <Input
          label={copy.board.groupNameLabel}
          value={name}
          maxLength={14}
          autoFocus
          onChange={(event) => setName(event.target.value)}
        />
        <div className="flex justify-end">
          <Button type="submit" disabled={name.trim().length === 0}>
            {copy.board.cardSave}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
