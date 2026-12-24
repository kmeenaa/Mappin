// C5 확인 문제에서 AI 학생이 하는 말과 그 정답 여부. mock의 확인 문제 로직에서만 읽는다.
// 화면 컴포넌트는 이 파일을 절대 import하지 않는다 (CLAUDE.md: 정답/오개념은 브라우저로 보내지 않음).

export type CheckAnswerContent = {
  questionText: string;
  aiAnswer: string;
  isCorrect: boolean;
};

// 실제 차시의 정답은 아직 정해지지 않아 자리표시 문항을 쓴다 (docs/screens.md 8-4).
// 3문항 중 가운데 하나는 일부러 틀리게 두어, 설명하기 분기(C5 규칙)를 확인할 수 있게 한다.
const PLACEHOLDER_BANK: CheckAnswerContent[] = [
  { questionText: "오늘 배운 내용을 묻는 확인 문제 1 (자리표시)", aiAnswer: "이거 맞죠? (자리표시 답변)", isCorrect: true },
  {
    questionText: "오늘 배운 내용을 묻는 확인 문제 2 (자리표시)",
    aiAnswer: "음, 이거였나...? 확실하지 않아요 (자리표시 답변)",
    isCorrect: false,
  },
  { questionText: "오늘 배운 내용을 묻는 확인 문제 3 (자리표시)", aiAnswer: "이거라고 배운 것 같아요! (자리표시 답변)", isCorrect: true },
];

const BANK_BY_LESSON: Record<string, CheckAnswerContent[]> = {
  "example-unit1-lesson1": PLACEHOLDER_BANK,
};

export function getCheckAnswerBank(lessonId: string): CheckAnswerContent[] {
  return BANK_BY_LESSON[lessonId] ?? PLACEHOLDER_BANK;
}
