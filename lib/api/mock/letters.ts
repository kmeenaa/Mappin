import type { Letter } from "@/lib/types";
import { letterSender, LETTER_TEXTS, type LetterNo } from "@/content/letters";
import type { StudentAnimal } from "@/content/students";
import { letterArrivals, type LetterArrivals } from "@/lib/rules/letters";
import { mockToday } from "@/lib/api/mock/clock";
import { readJson, writeJson } from "@/lib/api/mock/storage";

type StoredLetters = { arrivals: LetterArrivals; readAt: Partial<Record<LetterNo, string>> };

const key = (childId: string) => `mappin:letters:${childId}`;
const NUMBERS: LetterNo[] = [1, 2, 3];

function read(childId: string): StoredLetters {
  return readJson<StoredLetters>(key(childId)) ?? { arrivals: {}, readAt: {} };
}

export type LetterContext = {
  studentName: string;
  animal: StudentAnimal;
  firstBloomOn: string | null;
  hasFruitTree: boolean;
  unitAllFruit: boolean;
};

// 도착한(도착일이 오늘이거나 지난) 편지만 돌려준다. 못 받은 편지나 남은 날은 알려 주지 않는다.
export function mockGetLetters(childId: string, context: LetterContext): Letter[] {
  const today = mockToday();
  const stored = read(childId);
  const arrivals = letterArrivals({
    today,
    firstBloomOn: context.firstBloomOn,
    hasFruitTree: context.hasFruitTree,
    unitAllFruit: context.unitAllFruit,
    known: stored.arrivals,
  });
  writeJson(key(childId), { ...stored, arrivals });
  return NUMBERS.flatMap((no) => {
    const arrivedOn = arrivals[no];
    if (!arrivedOn || arrivedOn > today) return [];
    return [
      {
        id: `${childId}-letter-${no}`,
        no,
        from: letterSender(no, context.animal),
        body: LETTER_TEXTS[no](context.studentName),
        arrivedOn,
        readAt: stored.readAt[no] ?? null,
      },
    ];
  });
}

// 편지지를 닫으면 읽은 시각을 저장한다. 이미 읽은 편지는 그대로 둔다.
export function mockMarkLetterRead(letterId: string): void {
  const match = /^(.*)-letter-([123])$/.exec(letterId);
  if (!match) throw new Error(`알 수 없는 편지 id: ${letterId}`);
  const childId = match[1];
  const no = Number(match[2]) as LetterNo;
  const stored = read(childId);
  if (stored.readAt[no]) return;
  writeJson(key(childId), { ...stored, readAt: { ...stored.readAt, [no]: new Date().toISOString() } });
}
