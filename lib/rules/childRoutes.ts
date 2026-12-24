import type { Child } from "@/lib/types";

// A7 "아이를 누르면": 처음에는 A8, 그다음부터는 B0 (docs/screens.md A7).
// 튜토리얼은 홈의 오늘 할 일 카드에서 시작하므로 여기서 거치지 않는다.
export function routeForChild(child: Child): string {
  if (!child.welcomedAt) return "/welcome";
  return "/home";
}
