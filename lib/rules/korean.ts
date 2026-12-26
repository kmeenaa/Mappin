// 조사(과/와, 은/는 등)를 받침 유무에 맞게 고른다 (C4 완료 기준: "카드 이름의 받침에 맞게 조사가 바뀜").
function hasBatchim(word: string): boolean {
  const lastChar = word.trim().at(-1) ?? "";
  const code = lastChar.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return true; // 한글이 아니면 받침 있는 쪽을 기본값으로 둔다
  return (code - 0xac00) % 28 !== 0;
}

function withJosa(word: string, withBatchim: string, withoutBatchim: string): string {
  return `${word.trim()}${hasBatchim(word) ? withBatchim : withoutBatchim}`;
}

export function withGwa(word: string): string {
  return withJosa(word, "과", "와");
}

export function withIeyo(word: string): string {
  return withJosa(word, "이에요", "예요");
}

export function withEun(word: string): string {
  return withJosa(word, "은", "는");
}
