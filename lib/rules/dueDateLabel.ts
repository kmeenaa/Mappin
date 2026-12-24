const WEEKDAYS = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// 다음 쪽지시험 날짜 안내: "내일"이 아니면 실제 요일로 바꾼다 (docs/screens.md C5).
export function dueDateLabel(dueDate: string, today = new Date()): string {
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (dueDate === toIsoDate(tomorrow)) return "내일";
  const [year, month, day] = dueDate.split("-").map(Number);
  return WEEKDAYS[new Date(year, month - 1, day).getDay()];
}

// "12월 24일 목요일" 꼴의 날짜. 다음 쪽지시험 알약에 쓴다.
export function dueDateText(dueDate: string): string {
  const [year, month, day] = dueDate.split("-").map(Number);
  return `${month}월 ${day}일 ${WEEKDAYS[new Date(year, month - 1, day).getDay()]}`;
}

// "12월 30일" 꼴의 날짜. 요일 없이 짧게 쓸 때 쓴다.
export function dueDateShort(dueDate: string): string {
  const [, month, day] = dueDate.split("-").map(Number);
  return `${month}월 ${day}일`;
}
