import { z } from "zod";
import { letterSchema, villageSchema } from "@/lib/api/contract";
import { mockGetChild } from "@/lib/api/mock/children";
import { mockUnitSummaries } from "@/lib/api/mock/fixtures";
import { mockBloomedDays, mockGetGarden } from "@/lib/api/mock/garden";
import { mockGetLetters } from "@/lib/api/mock/letters";
import { mockGetUnitMap } from "@/lib/api/mock/unitMap";
import { litLanternsFor, villageStageFor } from "@/lib/rules/village";
import type { Letter, LessonNode, Quiz, Session, Village } from "@/lib/types";

// 나무를 계산할 기록. 가짜 API는 이 기기의 기록을, 실제 연결은 서버의 기록을 넣는다.
export type LearningRecords = { sessions: Session[]; quizzes: Quiz[]; practiceDone: boolean };

function treesByUnit(childId: string, records: LearningRecords): LessonNode[][] {
  return mockUnitSummaries.filter((u) => u.ready).map((u) => mockGetUnitMap(childId, u.id, records).nodes);
}

// B5 받은 편지. 학생을 아직 고르지 않았으면 편지도 없다.
export function lettersFor(childId: string, records: LearningRecords): Letter[] {
  const { student } = mockGetChild(childId);
  if (!student) return [];
  const units = treesByUnit(childId, records);
  const letters = mockGetLetters(childId, {
    studentName: student.name,
    animal: student.animal,
    firstBloomOn: [...mockBloomedDays(childId)].sort()[0] ?? null,
    hasFruitTree: units.some((nodes) => nodes.some((n) => n.tree === "fruit")),
    unitAllFruit: units.some((nodes) => nodes.length > 0 && nodes.every((n) => n.tree === "fruit")),
  });
  return z.array(letterSchema).parse(letters);
}

// B0 홈 마을 (뒤 숲, 화단, 등불, 게시판)
export function villageFor(childId: string, records: LearningRecords): Village {
  const units = treesByUnit(childId, records);
  const fruitTrees = units.flat().filter((n) => n.tree === "fruit").length;
  // 게시판에는 읽은 편지가 붙는다. 읽지 않은 편지는 먼저 봉투로 떨어진다(B5).
  const letters = lettersFor(childId, records);
  return villageSchema.parse({
    villageStage: villageStageFor(fruitTrees),
    fruitTrees,
    litLanterns: litLanternsFor(units),
    garden: mockGetGarden(childId),
    pinnedLetterIds: letters.filter((l) => l.readAt).map((l) => l.id),
  });
}
