// 가짜 데이터를 이 기기에만 저장한다. 실제 개인정보는 넣지 않는다 (docs/screens.md 8-4).
// 서버에서는(테스트 포함) window가 없으므로 메모리로만 동작한다.

const memory = new Map<string, string>();

function hasLocalStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function readJson<T>(key: string): T | null {
  const raw = hasLocalStorage() ? window.localStorage.getItem(key) : (memory.get(key) ?? null);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeJson<T>(key: string, value: T): void {
  const raw = JSON.stringify(value);
  if (hasLocalStorage()) {
    window.localStorage.setItem(key, raw);
  } else {
    memory.set(key, raw);
  }
}

// E1 "자료 삭제"/"탈퇴"에서만 쓴다. 되돌릴 수 없다.
export function removeJson(key: string): void {
  if (hasLocalStorage()) {
    window.localStorage.removeItem(key);
  } else {
    memory.delete(key);
  }
}

// 화단, 이번 주 계획처럼 아이 id별로 키가 여러 개(날짜마다) 생기는 데이터를 한 번에 지울 때 쓴다.
export function removeByPrefix(prefix: string): void {
  if (hasLocalStorage()) {
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(prefix)) toRemove.push(key);
    }
    toRemove.forEach((key) => window.localStorage.removeItem(key));
  } else {
    [...memory.keys()].filter((key) => key.startsWith(prefix)).forEach((key) => memory.delete(key));
  }
}
