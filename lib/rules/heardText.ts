// 음성 인식이 받아 적은 글과, 그 안에서 비슷한 소리를 고친 자리를 다룬다 (docs/screens.md 3-6, C3).
// 무엇을 고칠지는 서버가 정한다. 여기서는 고친 자리를 따라가며 되돌리기만 한다.

/** 고친 낱말 하나. start와 end는 지금 글에서의 자리이고 end는 포함하지 않는다 */
export type ChangedWord = { original: string; corrected: string; start: number; end: number };
export type HeardText = { rawText: string; text: string; changes: ChangedWord[] };

/** 나눠 녹음한 말을 차례대로 한 글로 잇는다. 아무 말도 없던 부분은 뺀다 */
export function joinHeard(parts: HeardText[]): HeardText {
  const joined: HeardText = { rawText: "", text: "", changes: [] };
  for (const part of parts) {
    if (part.text.trim() === "") continue;
    const gap = joined.text === "" ? "" : " ";
    const offset = joined.text.length + gap.length;
    joined.changes.push(...part.changes.map((c) => ({ ...c, start: c.start + offset, end: c.end + offset })));
    joined.rawText += gap + part.rawText;
    joined.text += gap + part.text;
  }
  return joined;
}

/** 아이가 글을 고친 뒤에도 고친 자리가 맞도록 옮긴다. 아이가 직접 손댄 낱말은 목록에서 뺀다 */
export function moveChanges(before: string, after: string, changes: ChangedWord[]): ChangedWord[] {
  const shorter = Math.min(before.length, after.length);
  let head = 0;
  while (head < shorter && before[head] === after[head]) head += 1;
  let tail = 0;
  while (tail < shorter - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail += 1;
  const editEnd = before.length - tail;
  const shift = after.length - before.length;
  return changes.flatMap((c) => {
    if (c.end <= head) return [c];
    if (c.start >= editEnd) return [{ ...c, start: c.start + shift, end: c.end + shift }];
    return [];
  });
}

/** 고른 낱말 하나만 들은 그대로 되돌린다. 같은 낱말이 여러 번 나와도 그 자리만 바뀐다 */
export function revertChange(text: string, changes: ChangedWord[], target: ChangedWord): Omit<HeardText, "rawText"> {
  const shift = target.original.length - (target.end - target.start);
  return {
    text: text.slice(0, target.start) + target.original + text.slice(target.end),
    changes: changes
      .filter((c) => c !== target)
      .map((c) => (c.start >= target.end ? { ...c, start: c.start + shift, end: c.end + shift } : c)),
  };
}
