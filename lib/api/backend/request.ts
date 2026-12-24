// 백엔드에 요청을 보내고, 응답이 약속한 모양인지 확인한다.

import { apiErrorBodySchema } from "@/lib/api/contract";

export const BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "https://mappin-api-xe0p.onrender.com").replace(/\/+$/, "");

// Render 무료 서버는 쉬고 있다가 첫 요청에 깨어나는 데 50초쯤 걸린다.
const TIMEOUT_MS = 60_000;
const FALLBACK_MESSAGE = "잠깐 문제가 생겼어요. 조금 뒤에 다시 해 볼까요?";

type Schema<T> = { parse: (value: unknown) => T };

// 한 화면이 같은 자료를 동시에 여러 번 부르면 요청 하나를 나눠 쓴다. 무언가를 바꾸면 새로 읽는다.
const reading = new Map<string, Promise<unknown>>();

async function send(method: string, path: string, body?: unknown): Promise<unknown> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    // detail이 문장이면 아이에게 그대로 보여 줘도 되는 말이다. 형식 오류(422)는 목록으로 오므로 쓰지 않는다.
    const parsed = apiErrorBodySchema.safeParse(json);
    throw new Error(parsed.success ? parsed.data.detail : FALLBACK_MESSAGE);
  }
  return json;
}

export async function get<T>(path: string, schema: Schema<T>): Promise<T> {
  let pending = reading.get(path);
  if (!pending) {
    const started = send("GET", path).finally(() => {
      if (reading.get(path) === started) reading.delete(path);
    });
    reading.set(path, started);
    pending = started;
  }
  return schema.parse(await pending);
}

export async function write<T>(method: "POST" | "PUT", path: string, schema: Schema<T>, body?: unknown): Promise<T> {
  try {
    return schema.parse(await send(method, path, body));
  } finally {
    reading.clear();
  }
}
