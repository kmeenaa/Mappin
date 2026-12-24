// B4 학습계획표의 요일 칸을 그리기 위한 순수 날짜 계산. weekStart는 항상 월요일(YYYY-MM-DD).
const WEEKDAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"] as const;

export function datesForWeek(weekStart: string): string[] {
  const [year, month, day] = weekStart.split("-").map(Number);
  const start = new Date(year, month - 1, day);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const y = d.getFullYear();
    const m = `${d.getMonth() + 1}`.padStart(2, "0");
    const dd = `${d.getDate()}`.padStart(2, "0");
    return `${y}-${m}-${dd}`;
  });
}

export function weekdayLabel(index: number): string {
  return WEEKDAY_LABELS[index] ?? "";
}
