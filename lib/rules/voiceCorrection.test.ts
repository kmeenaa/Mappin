import { describe, expect, it } from "vitest";
import { correctTranscript } from "@/lib/rules/voiceCorrection";

describe("correctTranscript", () => {
  it("replaces a word that sounds close to one the child already wrote", () => {
    const result = correctTranscript("자근창자 가 중요해요", ["작은창자"]);
    expect(result.correctedText).toContain("작은창자");
    expect(result.changed).toHaveLength(1);
    expect(result.changed[0]).toMatchObject({ original: "자근창자", corrected: "작은창자" });
  });

  it("does not change a word that is already exactly in the hint list", () => {
    const result = correctTranscript("작은창자 중요해요", ["작은창자"]);
    expect(result.changed).toHaveLength(0);
    expect(result.correctedText).toBe("작은창자 중요해요");
  });

  it("does not invent words that are not close to any hint", () => {
    const result = correctTranscript("전혀 다른 문장입니다", ["작은창자"]);
    expect(result.changed).toHaveLength(0);
    expect(result.correctedText).toBe("전혀 다른 문장입니다");
  });

  it("keeps the wrong content when the child says something incorrect but close in sound", () => {
    // 내용을 고치는 게 아니라 "소리"만 보정한다. 힌트에 없는 개념은 안 바뀐다.
    const result = correctTranscript("큰창자가 영양소를 흡수해요", ["작은창자", "영양소"]);
    expect(result.correctedText).toContain("큰창자");
  });

  it("handles an empty hint list without throwing", () => {
    const result = correctTranscript("아무 말이나", []);
    expect(result.correctedText).toBe("아무 말이나");
    expect(result.changed).toHaveLength(0);
  });
});
