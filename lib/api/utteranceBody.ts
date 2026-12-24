import type { Utterance } from "@/lib/types";

// 아이가 한 말을 서버에 보내는 모양. 설명(C3), 다시 설명(C5, D4), 되묻기 답(D4)이 같은 본문을 쓴다.
// 화면의 rawText, correctedText, confirmedText는 각각 raw_text, corrected_text, final_text에 대응한다 (docs/screens.md 8-2).
export type UtteranceBody =
  | { input_type: "voice"; raw_text: string; corrected_text: string; final_text: string; line_id?: string }
  | { input_type: "text"; final_text: string; line_id?: string };

export function toUtteranceBody(utterance: Utterance): UtteranceBody {
  // 질문받기(C4)의 답이면 학생이 물은 선의 id도 보낸다.
  const line = utterance.lineId ? { line_id: utterance.lineId } : {};
  // 음성인데 들은 글이 비어 있으면 서버가 422로 거절하므로, 글로 쓴 것으로 보낸다.
  if (utterance.input === "voice" && utterance.rawText.trim() !== "") {
    return {
      input_type: "voice",
      raw_text: utterance.rawText,
      corrected_text: utterance.correctedText,
      final_text: utterance.confirmedText,
      ...line,
    };
  }
  return { input_type: "text", final_text: utterance.confirmedText, ...line };
}
