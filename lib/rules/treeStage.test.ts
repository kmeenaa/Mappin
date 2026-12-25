import { describe, expect, it } from "vitest";
import { treeStageFor } from "@/lib/rules/treeStage";

describe("treeStageFor", () => {
  it("수업을 하지 않았으면 빈 땅", () => {
    expect(treeStageFor({ lessonFinished: false, passedRounds: [] })).toBe("none");
  });
  it("수업을 마치면 새싹", () => {
    expect(treeStageFor({ lessonFinished: true, passedRounds: [] })).toBe("sprout");
  });
  it("쪽지시험 1, 2, 3회차를 통과하면 묘목, 자란 나무, 열매 나무", () => {
    expect(treeStageFor({ lessonFinished: true, passedRounds: [1] })).toBe("sapling");
    expect(treeStageFor({ lessonFinished: true, passedRounds: [1, 2] })).toBe("grown");
    expect(treeStageFor({ lessonFinished: true, passedRounds: [1, 2, 3] })).toBe("fruit");
  });
  it("앞 회차를 건너뛰고 통과해도 더 높은 단계로 올라간다", () => {
    expect(treeStageFor({ lessonFinished: true, passedRounds: [3] })).toBe("fruit");
  });
});
