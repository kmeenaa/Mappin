import type { LessonPublic, UnitSummary } from "@/lib/types";
import lesson1 from "@/content/lessons/lesson-2-1.json";
import lesson2 from "@/content/lessons/lesson-2-2.json";
import lesson3 from "@/content/lessons/lesson-2-3.json";
import lesson4 from "@/content/lessons/lesson-2-4.json";
import lesson5 from "@/content/lessons/lesson-2-5.json";
import lesson6 from "@/content/lessons/lesson-2-6.json";
import lesson7 from "@/content/lessons/lesson-2-7.json";

// 프로토타입 범위: 5-1 4단원 "우리 몸의 구조와 기능" 전체(7차시, docs/screens.md 8-4).
export const mockLessons: LessonPublic[] = [lesson1, lesson2, lesson3, lesson4, lesson5, lesson6, lesson7] as LessonPublic[];

import unitList from "@/content/lessons/units.json";

export const mockUnitSummaries: UnitSummary[] = unitList as UnitSummary[];

export const mockUnits: { id: string; title: string; lessonCount: number }[] = [
  { id: "unit-2", title: "우리 몸의 구조와 기능", lessonCount: 7 },
];
