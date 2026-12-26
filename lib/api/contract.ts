// 가짜 데이터와 실제 백엔드의 응답을 같은 형식으로 확인하는 Zod 스키마 (docs/screens.md 1-1, 8-1).
// 화면에서 쓰는 lib/types.ts의 타입과 1:1로 맞춘다. 새 화면을 만들 때 필요한 스키마를 추가한다.

import { z } from "zod";
import { TEACHER_LOOKS } from "@/lib/teachers";
import { STUDENT_ANIMALS } from "@/content/students";

// 학생은 1종 고정, 이름만 정한다.
export const studentSchema = z.object({ animal: z.enum(STUDENT_ANIMALS).default("bear"), name: z.string() });

const tutorialBoardSchema = z.object({
  cards: z.array(z.object({ text: z.string(), x: z.number(), y: z.number(), stage: z.union([z.literal(4), z.literal(5)]) })),
  links: z.array(z.object({ from: z.string(), to: z.string(), label: z.string().nullable(), stage: z.union([z.literal(4), z.literal(5)]) })),
  box: z.object({ name: z.string(), cards: z.array(z.string()) }),
  memo: z.object({ card: z.string(), text: z.string() }),
});

export const tutorialLessonSchema = z.object({
  title: z.string(),
  pageRange: z.string(),
  todayQuestion: z.string(),
  learnToday: z.string(),
  cards: z.array(z.string()).min(1),
  typingWord: z.string(),
  board: tutorialBoardSchema,
});

export const childSchema = z.object({
  id: z.string(),
  nickname: z.string(),
  grade: z.literal(5),
  teacher: z.enum(TEACHER_LOOKS).default("boy"),
  student: studentSchema.nullable(),
  hasPin: z.boolean().default(false),
  welcomedAt: z.string().nullable(),
  practiceDoneAt: z.string().nullable(),
  voiceAllowed: z.boolean(),
  friendsAllowed: z.boolean(),
});

// 브라우저로 보내도 되는 차시 내용만 담는다. 정답, 필요한 내용, 오개념은 넣지 않는다.
export const lessonPublicSchema = z.object({
  id: z.string(),
  unitTitle: z.string(),
  title: z.string(),
  todayQuestion: z.string(),
  recallQuestions: z.array(z.string()),
  pageRange: z.string().optional(),
});

export const unitSummarySchema = z.object({
  id: z.string(),
  order: z.number(),
  title: z.string(),
  ready: z.boolean(),
  semester: z.enum(["5-1", "5-2"]),
});

export const homeTaskSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("practice") }),
  z.object({ kind: z.literal("resume"), target: z.enum(["session", "quiz", "check"]), id: z.string(), title: z.string() }),
  z.object({ kind: z.literal("plan") }),
  z.object({ kind: z.literal("missedQuiz"), quizId: z.string(), title: z.string() }),
  z.object({ kind: z.literal("quiz"), quizId: z.string(), title: z.string() }),
  z.object({ kind: z.literal("lesson"), lessonId: z.string(), title: z.string() }),
  z.object({ kind: z.literal("finished") }),
  z.object({ kind: z.literal("free") }),
]);

export const lessonStepSchema = z.enum(["keywords", "board", "explain", "question", "check", "done"]);
export const quizStepSchema = z.enum(["start", "solve", "grade", "reteach", "done"]);
export const quizKindSchema = z.enum(["basic", "quiz"]);

export const cardSchema = z.object({
  id: z.string(),
  text: z.string(),
  memo: z.string().nullable(),
  x: z.number(),
  y: z.number(),
  placed: z.boolean().optional(),
});

export const boxSchema = z.object({
  id: z.string(),
  name: z.string(),
  cardIds: z.array(z.string()),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
});

export const lineSchema = z.object({
  id: z.string(),
  from: z.string(),
  to: z.string(),
  label: z.string().nullable(),
  direction: z.enum(["forward", "backward", "both"]).optional(),
});

export const boardSchema = z.object({
  cards: z.array(cardSchema),
  boxes: z.array(boxSchema),
  lines: z.array(lineSchema),
});

export const boardCoverageSchema = z.object({
  filled: z.number(),
  total: z.number(),
  needed: z.number(),
  left: z.number(),
  passed: z.boolean(),
  countedIds: z.array(z.string()),
});

export const boardSaveResultSchema = z.object({
  version: z.number(),
  changed: z.boolean(),
  coverage: boardCoverageSchema,
});

export const utteranceSchema = z.object({
  id: z.string(),
  kind: z.enum(["explain", "answer", "reteach", "askBack"]),
  input: z.enum(["voice", "text"]),
  rawText: z.string(),
  correctedText: z.string(),
  confirmedText: z.string(),
  lineId: z.string().optional(),
  itemId: z.string().optional(),
  createdAt: z.string(),
});

export const stepTimeSchema = z.object({
  step: z.union([lessonStepSchema, quizStepSchema]),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
});

export const sessionSchema = z.object({
  id: z.string(),
  childId: z.string(),
  lessonId: z.string(),
  step: lessonStepSchema,
  board: boardSchema,
  coverage: boardCoverageSchema.nullable(),
  utterances: z.array(utteranceSchema),
  stepTimes: z.array(stepTimeSchema),
  finishedAt: z.string().nullable(),
});

export const aiStateSchema = z.enum(["correct", "confused", "unknown", "wrong", "forgotten"]);

export const evidenceSchema = z.object({
  kind: z.enum(["relation", "reason", "wrong"]),
  source: z.enum(["board", "speech"]),
  text: z.string(),
});

export const quizResultSchema = z.object({
  attemptNo: z.number(),
  aiCorrect: z.boolean(),
  state: aiStateSchema,
  evidence: z.array(evidenceSchema),
  aiLine: z.string().nullable(),
  canReExplain: z.boolean(),
  reExplainsLeft: z.number(),
  correctAnswer: z.string().nullable(),
  answerReason: z.string().nullable(),
});

export const hintSchema = z.object({
  step: z.union([z.literal(1), z.literal(2)]),
  text: z.string(),
});

export const quizItemTypeSchema = z.enum(["multiple_choice", "ox", "short_answer"]);
export const quizItemSchema = z.object({
  itemId: z.string(),
  position: z.number(),
  prompt: z.string(),
  qtype: quizItemTypeSchema,
  choices: z.record(z.string(), z.string()).optional(),
  attemptNo: z.number(),
  aiAnswer: z.string(),
  aiReason: z.string(),
  result: quizResultSchema.nullable(),
  hints: z.array(hintSchema),
  canHint: z.boolean(),
  hintSteps: z.number(),
});

export const quizSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  lessonId: z.string(),
  roundNo: z.number(),
  kind: quizKindSchema,
  dueDate: z.string(),
  status: z.enum(["scheduled", "in_progress", "done"]),
  followup: z.string().nullable(),
  items: z.array(quizItemSchema),
});

export const finishSessionResultSchema = z.object({
  session: sessionSchema,
  basicQuiz: quizSchema.nullable(),
  quiz: quizSchema,
});

// 단원 숲 (B1).
export const treeStageSchema = z.enum(["none", "sprout", "sapling", "grown", "fruit"]);
export const lessonNodeSchema = z.object({
  lessonId: z.string(),
  order: z.number(),
  title: z.string(),
  tree: treeStageSchema,
  grewToday: z.boolean().default(false),
  nextQuizDate: z.string().nullable(),
  // 지금 볼 수 있는(예정일이 된) 쪽지시험. 없으면 null
  dueQuizId: z.string().nullable(),
});
export const unitMapSchema = z.object({
  unitId: z.string(),
  title: z.string(),
  semester: z.enum(["5-1", "5-2"]),
  treeType: z.string(),
  practiceDone: z.boolean(),
  nodes: z.array(lessonNodeSchema),
});

export const forestUnitSchema = z.object({
  unitId: z.string(),
  order: z.number(),
  title: z.string(),
  semester: z.enum(["5-1", "5-2"]),
  locked: z.boolean(),
  treeType: z.string(),
  nodes: z.array(lessonNodeSchema),
});
export const forestSchema = z.object({
  subject: z.string(),
  semester: z.enum(["5-1", "5-2"]),
  practiceDone: z.boolean(),
  units: z.array(forestUnitSchema),
  focusLessonId: z.string().nullable(),
});

// 학교 앞 화단 (B0, B2).
export const gardenSchema = z.object({
  current: z.object({ waterCount: z.number(), stage: z.enum(["seed", "sprout", "leaf", "bud", "bloom"]) }),
  bloomed: z.array(z.object({ bloomedOn: z.string() })),
  canWaterToday: z.boolean(),
});

// 떠난 친구의 편지 (B5).
export const villageSchema = z.object({
  villageStage: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  fruitTrees: z.number().int().min(0),
  litLanterns: z.number().int().min(0),
  garden: gardenSchema,
  pinnedLetterIds: z.array(z.string()),
});

export const letterSchema = z.object({
  id: z.string(),
  no: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  from: z.string(),
  body: z.string(),
  arrivedOn: z.string(),
  readAt: z.string().nullable(),
});

export const planItemSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("lesson"), date: z.string(), lessonId: z.string(), done: z.boolean() }),
  z.object({ kind: z.literal("quiz"), date: z.string(), quizId: z.string(), done: z.boolean() }),
  z.object({ kind: z.literal("rest"), date: z.string(), approval: z.enum(["pending", "approved"]) }),
]);

export const weekPlanSchema = z.object({
  weekStart: z.string(),
  plannedAt: z.string().nullable(),
  items: z.array(planItemSchema),
});

// E1 동의 관리.
const consentEntrySchema = z.object({ agreed: z.boolean(), at: z.string() });
export const consentStatusSchema = z.object({
  terms: consentEntrySchema,
  childData: consentEntrySchema,
  voice: consentEntrySchema,
  research: consentEntrySchema,
  friendsVisibility: consentEntrySchema,
});

export const apiErrorBodySchema = z.object({
  detail: z.string(),
});

export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>;
