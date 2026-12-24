import { httpApi } from "@/lib/api/http";
import { mockApi } from "@/lib/api/mock";

// NEXT_PUBLIC_API_MODE로 가짜 데이터와 실제 백엔드를 바꾼다. 화면 코드는 고치지 않는다 (docs/screens.md 9-3).
export const api = process.env.NEXT_PUBLIC_API_MODE === "http" ? httpApi : mockApi;
