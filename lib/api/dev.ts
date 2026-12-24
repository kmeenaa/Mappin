// T1(`/dev/session/[id]`) 전용 함수. 일반 화면의 lib/api와 분리해서, 다른 화면이 실수로
// 이 파일을 가져다 쓰는 일이 없게 한다 (CLAUDE.md: 정답/오개념은 화면 코드가 읽지 못하게 함).

import { mockGetSession } from "@/lib/api/mock/sessions";
import { mockGetQuizzesForSession } from "@/lib/api/mock/quizzes";
import { mockToday } from "@/lib/api/mock/clock";
import { getQuizItemBank } from "@/lib/api/mock/private/quizItemBank";
import { getScriptForRound } from "@/lib/api/mock/private/quizScript";
import type { AIState, Quiz, Round, Session } from "@/lib/types";

export type DevQuizItem = {
  itemId: string;
  prompt: string;
  correctAnswer: string;
  state: AIState;
  retrySucceedsAtTry: 1 | 2 | null;
};

export type DevQuizView = {
  quiz: Quiz;
  items: DevQuizItem[];
};

export function devGetSession(sessionId: string): Session {
  return mockGetSession(sessionId);
}

export function devGetQuizzesForSession(sessionId: string): DevQuizView[] {
  return mockGetQuizzesForSession(sessionId).map((quiz) => {
    const bank = getQuizItemBank(quiz.lessonId);
    const script = getScriptForRound(quiz.roundNo as Round);
    const count = quiz.kind === "basic" ? 3 : 5;
    const items = Array.from({ length: count }, (_, index) => {
      const content = bank[index % bank.length];
      const s = script[index % script.length];
      return {
        itemId: content.id,
        prompt: content.prompt,
        correctAnswer: content.correctAnswer,
        state: s.state,
        retrySucceedsAtTry: s.retrySucceedsAtTry,
      };
    });
    return { quiz, items };
  });
}

export function devToday(): string {
  return mockToday();
}
