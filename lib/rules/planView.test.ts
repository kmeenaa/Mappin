import { describe, expect, it } from "vitest";
import type { Quiz } from "@/lib/types";
import { lessonName, lessonOrder, lessonShortTitle, overdueQuizzes, quizzesInWeek, weekRangeLabel } from "@/lib/rules/planView";

function quiz(id: string, dueDate: string, status: Quiz["status"], roundNo = 1, kind: Quiz["kind"] = "quiz"): Quiz {
  return { id, sessionId: "s", lessonId: "l", roundNo, kind, dueDate, status, followup: null, items: [] };
}

const week = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"];

describe("planView", () => {
  it("차시 이름에서 번호와 이름을 뗀다", () => {
    expect(lessonOrder("1차시. 뼈와 근육")).toBe(1);
    expect(lessonName("1차시. 뼈와 근육")).toBe("뼈와 근육");
    expect(lessonShortTitle("2차시. 소화")).toBe("2차시 소화");
    expect(lessonShortTitle("연습")).toBe("연습");
  });

  it("이번 주 칸에는 끝난 시험과 앞으로 볼 시험만 넣고 기본 문제는 뺀다", () => {
    const list = [
      quiz("a", "2026-12-21", "done"),
      quiz("b", "2026-12-22", "scheduled"), // 밀림
      quiz("c", "2026-12-24", "scheduled"),
      quiz("d", "2026-12-24", "scheduled", 0, "basic"),
      quiz("e", "2027-01-05", "scheduled"),
    ];
    expect(quizzesInWeek(list, week, "2026-12-23").map((q) => q.id)).toEqual(["a", "c"]);
  });

  it("밀린 쪽지시험은 예정일이 지났고 아직 안 본 시험이다", () => {
    const list = [quiz("a", "2026-12-21", "done"), quiz("b", "2026-12-22", "scheduled"), quiz("c", "2026-12-23", "scheduled")];
    expect(overdueQuizzes(list, "2026-12-23").map((q) => q.id)).toEqual(["b"]);
  });

  it("주 범위 글자를 만든다", () => {
    expect(weekRangeLabel(week)).toBe("12월 21일 ~ 12월 27일");
  });
});
