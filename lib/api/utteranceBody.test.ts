import { describe, expect, it } from "vitest";
import type { Utterance } from "@/lib/types";
import { toUtteranceBody } from "./utteranceBody";

const base: Utterance = {
  id: "u1",
  kind: "explain",
  input: "voice",
  rawText: "혀랙이 현관을 타고 가",
  correctedText: "혈액이 혈관을 타고 가",
  confirmedText: "혈액이 혈관을 타고 온몸으로 가",
  itemId: "item-1",
  createdAt: "2026-12-24T00:00:00.000Z",
};

describe("toUtteranceBody", () => {
  it("음성은 들은 글, 보정한 글, 최종 글을 모두 보낸다", () => {
    expect(toUtteranceBody(base)).toEqual({
      input_type: "voice",
      raw_text: "혀랙이 현관을 타고 가",
      corrected_text: "혈액이 혈관을 타고 가",
      final_text: "혈액이 혈관을 타고 온몸으로 가",
    });
  });

  it("글로 쓴 말은 최종 글만 보낸다", () => {
    const body = toUtteranceBody({ ...base, input: "text", rawText: "직접 쓴 글", correctedText: "직접 쓴 글", confirmedText: "직접 쓴 글" });
    expect(body).toEqual({ input_type: "text", final_text: "직접 쓴 글" });
  });

  it("음성인데 들은 글이 비어 있으면 글로 쓴 것으로 보낸다(서버 422 방지)", () => {
    const body = toUtteranceBody({ ...base, rawText: "  " });
    expect(body).toEqual({ input_type: "text", final_text: "혈액이 혈관을 타고 온몸으로 가" });
  });

  it("질문받기의 답은 물어본 선의 id를 함께 보낸다", () => {
    const body = toUtteranceBody({ ...base, input: "text", kind: "answer", lineId: "line-3" });
    expect(body).toEqual({ input_type: "text", final_text: base.confirmedText, line_id: "line-3" });
  });

  it("id, kind, itemId, createdAt은 본문에 넣지 않는다", () => {
    expect(Object.keys(toUtteranceBody(base)).sort()).toEqual(["corrected_text", "final_text", "input_type", "raw_text"]);
  });
});
