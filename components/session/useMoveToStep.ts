import { useRouter } from "next/navigation";
import { routeForStep } from "@/lib/rules/sessionRoutes";
import type { LessonStep } from "@/lib/types";
import { useBoardStore } from "@/stores/boardStore";

/** 판서를 저장하고 수업의 다른 단계 화면으로 간다. 앞으로 갈 때와 되돌아갈 때 모두 쓴다. */
export function useMoveToStep(sessionId: string): (step: LessonStep) => Promise<void> {
  const router = useRouter();
  const goToStep = useBoardStore((state) => state.goToStep);
  return async (step) => {
    if (await goToStep(step)) router.push(routeForStep(step, sessionId));
  };
}
