import { describe, expect, it } from "vitest";
import { mockApi } from "@/lib/api/mock";
import { childSchema, homeTaskSchema, lessonPublicSchema, villageSchema } from "@/lib/api/contract";

describe("mockApi", () => {
  it("getChildren returns data matching the contract", async () => {
    const children = await mockApi.getChildren();
    expect(children.length).toBeGreaterThan(0);
    for (const child of children) {
      expect(() => childSchema.parse(child)).not.toThrow();
    }
  });

  it("getLessons returns data matching the contract and never leaks answer fields", async () => {
    const lessons = await mockApi.getLessons();
    expect(lessons.length).toBeGreaterThan(0);
    for (const lesson of lessons) {
      expect(() => lessonPublicSchema.parse(lesson)).not.toThrow();
      expect(lesson).not.toHaveProperty("answer");
      expect(lesson).not.toHaveProperty("misconceptions");
    }
  });

  it("getUnits lists the island zones in order and every ready unit has lessons", async () => {
    const units = await mockApi.getUnits();
    for (const semester of ["5-1", "5-2"] as const) {
      expect(units.filter((u) => u.semester === semester).map((u) => u.order)).toEqual([1, 2, 3, 4]);
    }
    const lessons = await mockApi.getLessons();
    for (const unit of units.filter((u) => u.ready)) {
      expect(lessons.some((l) => l.unitTitle === unit.title)).toBe(true);
    }
  });

  it("getHomeTask asks for 연습 수업(A9) before anything else when it hasn't been done", async () => {
    const children = await mockApi.getChildren();
    const task = await mockApi.getHomeTask(children[0].id);
    expect(() => homeTaskSchema.parse(task)).not.toThrow();
    expect(task.kind).toBe("practice");
  });

  it("getHomeTask asks to plan the week when there is no plan yet", async () => {
    const children = await mockApi.getChildren();
    await mockApi.markPracticeDone(children[0].id);
    const task = await mockApi.getHomeTask(children[0].id);
    expect(() => homeTaskSchema.parse(task)).not.toThrow();
    expect(task.kind).toBe("plan");
  });

  it("getHomeTask returns the next unattempted lesson once the week is planned", async () => {
    const children = await mockApi.getChildren();
    await mockApi.markPracticeDone(children[0].id);
    await mockApi.createWeekPlan(children[0].id);
    const task = await mockApi.getHomeTask(children[0].id);
    expect(() => homeTaskSchema.parse(task)).not.toThrow();
    expect(task.kind).toBe("lesson");
  });

  it("getHomeTask rejects an unknown childId", async () => {
    await expect(mockApi.getHomeTask("no-such-child")).rejects.toThrow();
  });
  it("setPlanDay places lessons freely (no weekly cap), one lesson/rest slot per day, and moves a lesson that is placed twice", async () => {
    const children = await mockApi.getChildren();
    const childId = children[0].id;
    const lessons = await mockApi.getLessons();
    const plan = await mockApi.createWeekPlan(childId);
    const days = [0, 1, 2, 3].map((i) => {
      const [y, m, d] = plan.weekStart.split("-").map(Number);
      const date = new Date(y, m - 1, d + i);
      return `${date.getFullYear()}-${`${date.getMonth() + 1}`.padStart(2, "0")}-${`${date.getDate()}`.padStart(2, "0")}`;
    });

    let updated = plan;
    for (let i = 0; i < 4; i += 1) {
      updated = await mockApi.setPlanDay(childId, days[i], { kind: "lesson", lessonId: lessons[i % lessons.length].id });
    }
    expect(updated.items.filter((item) => item.kind === "lesson").length).toBeGreaterThanOrEqual(Math.min(4, lessons.length));

    // 같은 날에 다시 놓으면 그 날의 칸만 바뀐다.
    updated = await mockApi.setPlanDay(childId, days[0], { kind: "rest" });
    expect(updated.items.filter((item) => item.date === days[0] && item.kind !== "quiz")).toHaveLength(1);
    expect(updated.items.find((item) => item.date === days[0])?.kind).toBe("rest");

    // 같은 수업을 다른 날에 놓으면 옮겨 온다.
    updated = await mockApi.setPlanDay(childId, days[1], { kind: "lesson", lessonId: lessons[0].id });
    updated = await mockApi.setPlanDay(childId, days[2], { kind: "lesson", lessonId: lessons[0].id });
    expect(updated.items.filter((item) => item.kind === "lesson" && item.lessonId === lessons[0].id)).toHaveLength(1);

    // 비우기.
    updated = await mockApi.setPlanDay(childId, days[2], null);
    expect(updated.items.some((item) => item.date === days[2])).toBe(false);
  });

  it("getVillage gives the empty starting village for a new child", async () => {
    const children = await mockApi.getChildren();
    const village = await mockApi.getVillage(children[0].id);
    expect(() => villageSchema.parse(village)).not.toThrow();
    expect(village.villageStage).toBe(0);
    expect(village.fruitTrees).toBe(0);
    expect(village.litLanterns).toBe(0);
    expect(village.pinnedLetterIds).toEqual([]);
    expect(village.garden.canWaterToday).toBe(true);
  });

  it("숲: 두 학기 단원이 학기 순서로 오고, 열린 단원만 나무가 있다", async () => {
    const forest = await mockApi.getForest("child-1");
    expect(forest.units.map((u) => u.semester)).toEqual([...forest.units.map((u) => u.semester)].sort());
    const open = forest.units.filter((u) => !u.locked);
    expect(open.length).toBeGreaterThan(0);
    expect(open.every((u) => u.nodes.length > 0)).toBe(true);
    expect(forest.units.filter((u) => u.locked).every((u) => u.nodes.length === 0)).toBe(true);
    // 아직 수업한 차시가 없으면 첫 차시가 오늘 차시
    expect(forest.focusLessonId).toBe(open[0].nodes[0].lessonId);
  });

  it("숲: 다른 과목은 단원이 없다", async () => {
    const forest = await mockApi.getForest("child-1", { subject: "social" });
    expect(forest.units).toEqual([]);
    expect(forest.focusLessonId).toBeNull();
  });
});
