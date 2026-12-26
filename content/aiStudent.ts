// AI 학생이 쪽지시험에서 하는 말. 고정 문장이며 LLM이 만들지 않는다 (docs/screens.md 8-1).
// 맞았는지 틀렸는지는 여기서 드러나지 않는다 — 채점 전에는 아이도, 이 문장만으로는 알 수 없다.

export const aiStudent = {
  // 문제를 풀 때 보여주는 "한마디" (D2/D3). 맞았는지는 알 수 없게 고른다.
  speech: {
    answered: "제 생각엔 이거예요!",
    unknown: "음... 잘 모르겠어요",
  },

  // 채점이 다 끝난 뒤에만 보여주는 속마음 (D3/D4). docs 8-1의 aiLine 예시.
  reveal: {
    confused: "맞았지만 헷갈려요",
    forgot: "배웠는데 잊어버렸어요",
  },

  thinking: "배운 걸로 풀어볼게요!",
  askBackLine: (itemNumber: number) => `저 다 맞았어요! 근데 ${itemNumber}번은 왜 그런 거예요?`,
  gotIt: "이제 알겠어요!",
} as const;
