// 쪽지시험·기본 문제 문항 자료. mock의 시험 로직에서만 읽는다.
// 화면 컴포넌트는 이 파일을 절대 import하지 않는다 (CLAUDE.md: 정답/오개념은 브라우저로 보내지 않음).

import type { QuizItemType } from "@/lib/types";

export type QuizItemContent = {
  id: string;
  prompt: string;
  qtype: QuizItemType;
  choices?: Record<string, string>;
  correctAnswer: string; // 객관식: "2", OX: "O"/"X"
};

const PLACEHOLDER_BANK: QuizItemContent[] = [
  {
    id: "item-1",
    prompt: "오늘 배운 것 중 가장 먼저 떠오르는 것은 무엇인가요? (자리표시 문항)",
    qtype: "multiple_choice",
    choices: { "1": "보기 1", "2": "보기 2", "3": "보기 3", "4": "보기 4" },
    correctAnswer: "1",
  },
  {
    id: "item-2",
    prompt: "오늘 배운 두 낱말의 관계로 맞는 것은? (자리표시 문항)",
    qtype: "multiple_choice",
    choices: { "1": "보기 1", "2": "보기 2", "3": "보기 3", "4": "보기 4" },
    correctAnswer: "2",
  },
  {
    id: "item-3",
    prompt: "다음 중 오늘 배운 내용과 가장 거리가 먼 것은? (자리표시 문항)",
    qtype: "multiple_choice",
    choices: { "1": "보기 1", "2": "보기 2", "3": "보기 3", "4": "보기 4" },
    correctAnswer: "3",
  },
  {
    id: "item-4",
    prompt: "오늘 배운 내용을 가장 잘 설명한 문장은? (자리표시 문항)",
    qtype: "multiple_choice",
    choices: { "1": "보기 1", "2": "보기 2", "3": "보기 3", "4": "보기 4" },
    correctAnswer: "4",
  },
  {
    id: "item-5",
    prompt: "오늘 배운 내용을 실생활에 가장 잘 적용한 예는? (자리표시 문항)",
    qtype: "multiple_choice",
    choices: { "1": "보기 1", "2": "보기 2", "3": "보기 3", "4": "보기 4" },
    correctAnswer: "1",
  },
];

const BANK_BY_LESSON: Record<string, QuizItemContent[]> = {
  "example-unit1-lesson1": PLACEHOLDER_BANK,
};

export function getQuizItemBank(lessonId: string): QuizItemContent[] {
  return BANK_BY_LESSON[lessonId] ?? PLACEHOLDER_BANK;
}
