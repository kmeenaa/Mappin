import type { LetterNo } from "@/content/letters";

export type LetterArrivals = Partial<Record<LetterNo, string>>;

function nextDay(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + 1);
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

// B5 편지 조건 (PRD 3-15). 조건을 채운 다음 날 홈에 들어오면 편지가 온다.
// 1번: 화단에 첫 꽃이 핌, 2번: 첫 나무가 열매 나무가 됨, 3번: 한 단원의 나무가 모두 열매 나무가 됨.
// 한 번 정해진 도착일은 바뀌지 않는다(known). 새로 조건을 채운 편지만 도착일을 새로 정한다.
export function letterArrivals(input: {
  today: string;
  firstBloomOn: string | null;
  hasFruitTree: boolean;
  unitAllFruit: boolean;
  known: LetterArrivals;
}): LetterArrivals {
  const result: LetterArrivals = { ...input.known };
  if (!result[1] && input.firstBloomOn) result[1] = nextDay(input.firstBloomOn);
  if (!result[2] && input.hasFruitTree) result[2] = nextDay(input.today);
  if (!result[3] && input.unitAllFruit) result[3] = nextDay(input.today);
  return result;
}
