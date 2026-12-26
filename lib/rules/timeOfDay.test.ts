import { describe, expect, it } from "vitest";
import { skyLook } from "@/lib/rules/timeOfDay";

describe("skyLook", () => {
  it("낮 12시는 기본 하늘색이다", () => {
    expect(skyLook(12).skyTop).toBe("#6fb8e6");
    expect(skyLook(12).skyBottom).toBe("#a9d9f3");
  });
  it("0시와 24시는 같다", () => {
    expect(skyLook(0)).toEqual(skyLook(24));
  });
  it("밤 11시부터 새벽 5시까지는 어둡고 나머지는 파란 하늘이다", () => {
    expect(skyLook(23.5).skyTop).toBe("#1b2a55");
    expect(skyLook(3).skyTop).toBe("#1b2a55");
    expect(skyLook(5).skyTop).toBe("#1b2a55");
    expect(skyLook(6).skyTop).toBe("#6fb8e6");
    expect(skyLook(19).skyTop).toBe("#6fb8e6");
    expect(skyLook(22.5).skyTop).toBe("#6fb8e6");
  });
  it("사이 시각은 두 색 사이 값이다", () => {
    const mid = skyLook(5.25).skyTop;
    expect(mid).not.toBe(skyLook(5).skyTop);
    expect(mid).not.toBe(skyLook(5.5).skyTop);
  });
});
