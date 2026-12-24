// 비슷한 소리로 들린 낱말만 아이가 쓴 단어 목록으로 바꾼다. 문장을 다듬거나 내용을 채우지 않는다 (docs/screens.md 3-6).
// 끼워 넣을 수 있는 단어는 아이가 이미 쓴 카드/상자/선의 말뿐이다 (CLAUDE.md: 교장선생님과 같은 누설 방지 규칙을 따른다).

export type ChangedWord = { index: number; original: string; corrected: string };
export type CorrectionResult = { correctedText: string; changed: ChangedWord[] };

function levenshtein(a: string, b: string): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[a.length][b.length];
}

function closeEnoughThreshold(hintLength: number): number {
  return Math.max(1, Math.ceil(hintLength / 2));
}

// 단어 단위의 단순한 비교. 받침/조사가 섞인 한국어 형태소 분석은 하지 않는다 (가안).
export function correctTranscript(rawText: string, hints: string[]): CorrectionResult {
  const hintPool = [...new Set(hints.filter((hint) => hint.trim().length > 0))];
  const words = rawText.split(/(\s+)/); // 공백도 토큰으로 유지해 원문 구조를 보존한다.
  const changed: ChangedWord[] = [];

  const corrected = words.map((word, index) => {
    if (word.trim() === "") return word;
    if (hintPool.includes(word)) return word;

    let bestHint: string | null = null;
    let bestDistance = Infinity;
    for (const hint of hintPool) {
      const distance = levenshtein(word, hint);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestHint = hint;
      }
    }

    if (bestHint && bestDistance > 0 && bestDistance <= closeEnoughThreshold(bestHint.length)) {
      changed.push({ index, original: word, corrected: bestHint });
      return bestHint;
    }
    return word;
  });

  return { correctedText: corrected.join(""), changed };
}
