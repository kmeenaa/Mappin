// A5에서 고르는 선생님(나) 캐릭터. 새 모델이 생기면 이 목록과 모델 파일만 더한다.
export const TEACHER_LOOKS = ["boy", "girl", "boy2", "girl2"] as const;
export type TeacherLook = (typeof TEACHER_LOOKS)[number];

export const TEACHER_MODEL_URL: Record<TeacherLook, string> = {
  boy: "/models/boy-teacher.glb",
  girl: "/models/girl-teacher.glb",
  boy2: "/models/boy2-teacher.glb",
  girl2: "/models/girl2-teacher.glb",
};

// A5의 선택 상자는 항상 4칸. 모델이 없는 칸은 "준비 중"으로 비워 둔다.
export const TEACHER_SLOT_COUNT = 4;
