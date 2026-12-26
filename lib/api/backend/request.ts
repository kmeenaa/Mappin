// 백엔드에 요청을 보내고, 응답이 약속한 모양인지 확인한다.

import { apiErrorBodySchema } from "@/lib/api/contract";

export const BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "https://mappin-api-xe0p.onrender.com").replace(/\/+$/, "");

// Render 무료 서버는 15분 동안 요청이 없으면 잠들고, 깨어나거나 다시 배포되는 데 1분 남짓 걸린다.
// 그동안은 연결이 안 되므로, 읽는 요청은 이 시간 안에서 다시 시도한다.
const WAKE_MS = 90_000;
const RETRY_DELAY_MS = 3_000;
const TIMEOUT_MS = 60_000;
// 이 시간 안에 답을 받은 적이 있으면 서버가 깨어 있다고 본다.
const AWAKE_MS = 10 * 60_000;
const FALLBACK_MESSAGE = "잠깐 문제가 생겼어요. 조금 뒤에 다시 해 볼까요?";

type Schema<T> = { parse: (value: unknown) => T };

// 한 화면이 같은 자료를 동시에 여러 번 부르면 요청 하나를 나눠 쓴다. 무언가를 바꾸면 새로 읽는다.
const reading = new Map<string, Promise<unknown>>();

// 서버에 닿지 못했다: 연결 실패, 시간 초과, 또는 서버 대신 Render가 돌려준 502·503·504.
class Unreachable extends Error {}

let lastAnswerAt = -Infinity;

async function send(method: string, path: string, body?: unknown, timeout = TIMEOUT_MS): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(timeout),
    });
  } catch (cause) {
    throw new Unreachable(FALLBACK_MESSAGE, { cause });
  }
  const json: unknown = await res.json().catch(() => null);
  // detail이 문장이면 아이에게 그대로 보여 줘도 되는 말이다. 형식 오류(422)는 목록으로 오므로 쓰지 않는다.
  const parsed = res.ok ? null : apiErrorBodySchema.safeParse(json);
  if (parsed && !parsed.success && [502, 503, 504].includes(res.status)) throw new Unreachable(FALLBACK_MESSAGE);
  lastAnswerAt = Date.now();
  if (parsed) throw new Error(parsed.success ? parsed.data.detail : FALLBACK_MESSAGE);
  return json;
}

// 여러 번 보내도 괜찮은 읽기만 다시 시도한다. 인터넷이 끊긴 것이면 기다리지 않는다.
async function read(path: string): Promise<unknown> {
  const deadline = Date.now() + WAKE_MS;
  for (;;) {
    try {
      return await send("GET", path, undefined, Math.min(TIMEOUT_MS, deadline - Date.now()));
    } catch (error) {
      const giveUp = Date.now() + RETRY_DELAY_MS >= deadline || navigator.onLine === false;
      if (!(error instanceof Unreachable) || giveUp) throw error;
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }
}

// 저장 요청을 반복하면 두 번 저장될 수 있다. 그래서 서버가 깨어난 것을 먼저 확인하고 한 번만 보낸다.
async function waitUntilAwake(): Promise<void> {
  if (Date.now() - lastAnswerAt > AWAKE_MS) await read("/health");
}

export async function get<T>(path: string, schema: Schema<T>): Promise<T> {
  let pending = reading.get(path);
  if (!pending) {
    const started = read(path).finally(() => {
      if (reading.get(path) === started) reading.delete(path);
    });
    reading.set(path, started);
    pending = started;
  }
  return schema.parse(await pending);
}

export async function write<T>(method: "POST" | "PUT", path: string, schema: Schema<T>, body?: unknown): Promise<T> {
  try {
    await waitUntilAwake();
    return schema.parse(await send(method, path, body));
  } finally {
    reading.clear();
  }
}
