"use client";

import { useState } from "react";
import { copy } from "@/content/copy";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";

type AttendanceBellProps = {
  open: boolean;
  onProceed: () => void;
};

// 교실에 들어간 뒤 출석과 종 (docs/screens.md C1 "P1"). 둘 다 진행 단계에는 세지 않고,
// 종을 치거나 "바로 시작"을 누르면 수업(C2)이 시작된다.
export function AttendanceBell({ open, onProceed }: AttendanceBellProps) {
  const [answered, setAnswered] = useState(false);

  return (
    <Sheet title={copy.attendance.title} open={open} onClose={onProceed}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col items-center gap-2">
          <Button variant="secondary" disabled={answered} onClick={() => setAnswered(true)}>
            {copy.attendance.callButton}
          </Button>
          {answered ? <p className="text-lg text-ink">{copy.attendance.response}</p> : null}
        </div>
        <Button onClick={onProceed}>{copy.attendance.bellButton}</Button>
        <button type="button" onClick={onProceed} className="min-h-11 text-sm text-ink-soft underline">
          {copy.attendance.skip}
        </button>
      </div>
    </Sheet>
  );
}
