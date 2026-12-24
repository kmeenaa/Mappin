import type { Quiz } from "@/lib/types";

// B4 학습계획표를 그리는 데 쓰는 순수 계산. 날짜는 모두 YYYY-MM-DD 문자열이다.

// "1차시. 뼈와 근육" -> 1
export function lessonOrder(title: string): number | null {
  const match = title.match(/^(\d+)차시/);
  return match ? Number(match[1]) : null;
}

// "1차시. 뼈와 근육" -> "뼈와 근육"
export function lessonName(title: string): string {
  return title.replace(/^\d+차시\.\s*/, "");
}

// "1차시. 뼈와 근육" -> "1차시 뼈와 근육"
export function lessonShortTitle(title: string): string {
  const order = lessonOrder(title);
  return order === null ? title : `${order}차시 ${lessonName(title)}`;
}

function isReviewQuiz(quiz: Quiz): boolean {
  return quiz.kind === "quiz" && quiz.roundNo >= 1;
}

// 이번 주 칸에 "자동"으로 들어가는 쪽지시험. 밀린 시험은 아래 칸으로 내려가므로 뺀다.
export function quizzesInWeek(quizzes: Quiz[], weekDates: string[], today: string): Quiz[] {
  return quizzes
    .filter((q) => isReviewQuiz(q) && weekDates.includes(q.dueDate) && (q.status === "done" || q.dueDate >= today))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.roundNo - b.roundNo);
}

// 예정일이 지났는데 아직 안 본 쪽지시험. 다시 끌어 놓을 수 있다.
export function overdueQuizzes(quizzes: Quiz[], today: string): Quiz[] {
  return quizzes
    .filter((q) => isReviewQuiz(q) && q.status !== "done" && q.dueDate < today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

// 예: "12월 21일 ~ 12월 27일"
export function weekRangeLabel(weekDates: string[]): string {
  const fmt = (date: string) => {
    const [, month, day] = date.split("-").map(Number);
    return `${month}월 ${day}일`;
  };
  return `${fmt(weekDates[0])} ~ ${fmt(weekDates[weekDates.length - 1])}`;
}
