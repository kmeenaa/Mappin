"use client";

import { useState } from "react";
import { copy } from "@/content/copy";
import { Sheet } from "@/components/ui/Sheet";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import type { LineDirection } from "@/lib/types";

const DIRECTIONS: LineDirection[] = ["forward", "backward", "both"];

type LinkLabelSheetProps = {
  open: boolean;
  initialLabel: string;
  initialDirection?: LineDirection;
  onClose: () => void;
  onSave: (label: string, direction: LineDirection) => void;
  onDelete: () => void;
};

// 선 위에 한마디를 쓴다. 비워 두고 넘어갈 수도 있다 (15자, docs/screens.md B4).
// 호출하는 쪽에서 key={linkId}를 주면 선이 바뀔 때마다 initialLabel로 다시 마운트된다.
export function LinkLabelSheet({ open, initialLabel, initialDirection = "forward", onClose, onSave, onDelete }: LinkLabelSheetProps) {
  const [label, setLabel] = useState(initialLabel);
  const [direction, setDirection] = useState<LineDirection>(initialDirection);

  return (
    <Sheet title={copy.board.linkLabelLabel} open={open} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <Input
          label={copy.board.linkLabelLabel}
          placeholder={copy.board.linkLabelPlaceholder}
          value={label}
          maxLength={15}
          onChange={(event) => setLabel(event.target.value)}
        />
        <div role="group" aria-label={copy.board.linkDirectionLabel} className="flex flex-col gap-2">
          <span className="text-base font-medium text-ink">{copy.board.linkDirectionLabel}</span>
          <div className="flex gap-2">
            {DIRECTIONS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={direction === value}
                aria-label={copy.board.linkDirectionNames[value]}
                onClick={() => setDirection(value)}
                className={`h-12 flex-1 rounded-[10px] border-2 font-display text-[22px] transition ${
                  direction === value ? "border-leaf-dark bg-leaf-dark text-paper" : "border-wood-light bg-paper text-ink hover:bg-cream"
                }`}
              >
                {copy.board.linkDirections[value]}
              </button>
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              onDelete();
              onClose();
            }}
          >
            {copy.board.cardDelete}
          </Button>
          <Button
            onClick={() => {
              onSave(label, direction);
              onClose();
            }}
          >
            {copy.board.cardSave}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
