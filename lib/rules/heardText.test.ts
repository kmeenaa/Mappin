import { describe, expect, it } from "vitest";
import { joinHeard, moveChanges, revertChange, type ChangedWord } from "@/lib/rules/heardText";

// "벼가 벼를"을 "뼈가 뼈를"로 고친 글
const TEXT = "뼈가 뼈를 당겨요";
const FIRST: ChangedWord = { original: "벼", corrected: "뼈", start: 0, end: 1 };
const SECOND: ChangedWord = { original: "벼", corrected: "뼈", start: 3, end: 4 };

describe("revertChange", () => {
  it("같은 낱말이 여러 번 나와도 누른 자리만 되돌린다", () => {
    expect(revertChange(TEXT, [FIRST, SECOND], SECOND)).toEqual({ text: "뼈가 벼를 당겨요", changes: [FIRST] });
  });

  it("길이가 달라지면 뒤에 있는 자리를 옮겨서 이어 되돌릴 수 있다", () => {
    const first: ChangedWord = { original: "그뉴윽", corrected: "근육", start: 0, end: 2 };
    const second: ChangedWord = { original: "벼", corrected: "뼈", start: 4, end: 5 };
    const once = revertChange("근육이 뼈를", [first, second], first);
    expect(once.text).toBe("그뉴윽이 뼈를");
    expect(revertChange(once.text, once.changes, once.changes[0]).text).toBe("그뉴윽이 벼를");
  });
});

describe("moveChanges", () => {
  it("앞에 글을 더 쓰면 뒤의 자리가 밀린다", () => {
    const after = `팔의 ${TEXT}`;
    const moved = moveChanges(TEXT, after, [FIRST, SECOND]);
    expect(moved.map((c) => after.slice(c.start, c.end))).toEqual(["뼈", "뼈"]);
    expect(moved.map((c) => c.start)).toEqual([3, 6]);
  });

  it("뒤에만 더 쓰면 그대로이고, 아이가 직접 고친 낱말은 뺀다", () => {
    expect(moveChanges(TEXT, `${TEXT}.`, [FIRST, SECOND])).toEqual([FIRST, SECOND]);
    expect(moveChanges(TEXT, "뼈가 살을 당겨요", [FIRST, SECOND])).toEqual([FIRST]);
    expect(moveChanges(TEXT, "", [FIRST, SECOND])).toEqual([]);
  });
});

describe("joinHeard", () => {
  it("나눠 녹음한 말을 잇고 고친 자리도 옮긴다", () => {
    const part = { rawText: "벼가 있어요", text: "뼈가 있어요", changes: [FIRST] };
    const joined = joinHeard([part, { rawText: "", text: "", changes: [] }, part]);
    expect(joined.rawText).toBe("벼가 있어요 벼가 있어요");
    expect(joined.text).toBe("뼈가 있어요 뼈가 있어요");
    expect(joined.changes.map((c) => c.start)).toEqual([0, 7]);
  });
});
