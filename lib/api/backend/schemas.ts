// 백엔드가 보내는 JSON의 모양 (backend/app/schemas.py와 같아야 한다). 이름은 snake_case, id는 숫자다.
// 화면이 쓰는 모양(lib/types.ts)으로는 mappers.ts가 바꾼다.

import { z } from "zod";
import { aiStateSchema, evidenceSchema, quizItemTypeSchema, quizKindSchema } from "@/lib/api/contract";

export const studentSchema = z.object({ id: z.number(), today: z.string() });

// --- 보호자 계정과 아이 프로필 ---

export const tokenSchema = z.object({ token: z.string() });
export const emailCheckSchema = z.object({ available: z.boolean() });
export const checkSchema = z.object({ ok: z.boolean() });

// pet은 아이가 가르치는 AI 학생이다 (화면에서는 student).
export const childSchema = z.object({
  id: z.number(),
  nickname: z.string(),
  grade: z.number(),
  teacher: z.string(),
  pet: z.object({ animal: z.string(), name: z.string() }).nullable(),
  has_pin: z.boolean(),
  welcomed_at: z.string().nullable(),
  practice_done_at: z.string().nullable(),
  voice_allowed: z.boolean(),
  friends_allowed: z.boolean(),
});

export const connectCodeSchema = z.object({ code: z.string(), expires_at: z.string() });
export const connectedSchema = z.object({ token: z.string(), child: childSchema });

const consentSchema = z.object({ agreed: z.boolean(), at: z.string() });

export const consentsSchema = z.object({
  terms: consentSchema,
  child_data: consentSchema,
  voice: consentSchema,
  research: consentSchema,
  friends_visibility: consentSchema,
});

// --- 수업과 시험 ---

const homeLessonSchema = z.object({
  id: z.string(),
  unit_name: z.string(),
  lesson_no: z.number(),
  session_id: z.number().nullable(),
  status: z.enum(["not_started", "teaching", "done"]),
});

const quizStatusSchema = z.enum(["scheduled", "in_progress", "done", "skipped"]);

export const quizSummarySchema = z.object({
  quiz_id: z.number(),
  session_id: z.number(),
  lesson_id: z.string(),
  round_no: z.number(),
  kind: quizKindSchema,
  due_date: z.string(),
  status: quizStatusSchema,
});

export const homeSchema = z.object({
  today: z.string(),
  lessons: z.array(homeLessonSchema),
  due_quizzes: z.array(quizSummarySchema),
});

export const lessonSchema = z.object({
  id: z.string(),
  unit_name: z.string(),
  lesson_no: z.number(),
  today_question: z.string(),
  recall_questions: z.array(z.string()),
});

export const boardSchema = z.object({
  cards: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      memo: z.string().nullable(),
      x: z.number(),
      y: z.number(),
      placed: z.boolean().optional(), // 이 칸이 생기기 전의 서버는 보내지 않는다
    }),
  ),
  boxes: z.array(
    z.object({
      id: z.string(),
      name: z.string().nullable(),
      card_ids: z.array(z.string()),
      x: z.number(),
      y: z.number(),
      w: z.number(),
      h: z.number(),
    }),
  ),
  lines: z.array(
    z.object({
      id: z.string(),
      from: z.string(),
      to: z.string(),
      label: z.string().nullable(),
      direction: z.enum(["forward", "both"]).optional(), // 이 칸이 생기기 전의 서버는 보내지 않는다
    }),
  ),
});

export const coverageSchema = z.object({
  filled: z.number(),
  total: z.number(),
  needed: z.number(),
  left: z.number(),
  passed: z.boolean(),
  counted_ids: z.array(z.string()),
});

export const boardSavedSchema = z.object({ version: z.number(), changed: z.boolean(), coverage: coverageSchema });

export const explanationSchema = z.object({
  id: z.number(),
  input_type: z.enum(["text", "voice"]),
  raw_text: z.string().nullable(),
  corrected_text: z.string().nullable(),
  final_text: z.string(),
  line_id: z.string().nullable(),
  created_at: z.string(),
});

export const sessionSchema = z.object({
  id: z.number(),
  student_id: z.number(),
  lesson_id: z.string(),
  status: z.enum(["teaching", "done"]),
  started_at: z.string(),
  finished_at: z.string().nullable(),
});

export const sessionDetailSchema = z.object({
  session: sessionSchema,
  board: z.object({ data: boardSchema }).nullable(),
  explanations: z.array(explanationSchema),
  coverage: coverageSchema,
});

export const heardSchema = z.object({
  raw_text: z.string(),
  text: z.string(),
  changes: z.array(z.object({ heard: z.string(), word: z.string(), start: z.number(), end: z.number() })),
});

export const scheduledQuizSchema = z.object({
  id: z.number(),
  round_no: z.number(),
  kind: quizKindSchema,
  due_date: z.string(),
  status: quizStatusSchema,
});

export const sessionFinishedSchema = z.object({
  session: sessionSchema,
  basic_quiz: scheduledQuizSchema.nullable(),
  quiz: scheduledQuizSchema,
});

const hintShownSchema = z.object({ step: z.union([z.literal(1), z.literal(2)]), text: z.string() });
export const hintSchema = hintShownSchema.extend({ hints_left: z.number() });

export const quizItemSchema = z.object({
  item_id: z.number(),
  position: z.number(),
  prompt: z.string(),
  qtype: quizItemTypeSchema,
  choices: z.record(z.string(), z.string()).nullable(),
  attempt_no: z.number(),
  ai_answer: z.string(),
  ai_reason: z.string(),
  result: z.object({
    attempt_no: z.number(),
    ai_correct: z.boolean(),
    state: aiStateSchema,
    evidence: z.array(evidenceSchema),
    ai_line: z.string().nullable(),
    can_re_explain: z.boolean(),
    re_explains_left: z.number(),
    correct_answer: z.string().nullable(),
    answer_reason: z.string().nullable(),
  }),
  hints: z.array(hintShownSchema),
  can_hint: z.boolean(),
  hint_steps: z.number(),
});

export const quizSchema = quizSummarySchema.extend({
  items: z.array(quizItemSchema),
  followup: z.object({ item_id: z.number(), answered: z.boolean() }).nullable(),
});

export const quizFinishedSchema = z.object({ next_quiz: scheduledQuizSchema.nullable() });

export type BackendChild = z.infer<typeof childSchema>;
export type BackendConsents = z.infer<typeof consentsSchema>;
export type BackendHome = z.infer<typeof homeSchema>;
export type BackendLesson = z.infer<typeof lessonSchema>;
export type BackendBoard = z.infer<typeof boardSchema>;
export type BackendCoverage = z.infer<typeof coverageSchema>;
export type BackendBoardSaved = z.infer<typeof boardSavedSchema>;
export type BackendExplanation = z.infer<typeof explanationSchema>;
export type BackendSessionDetail = z.infer<typeof sessionDetailSchema>;
export type BackendQuizSummary = z.infer<typeof quizSummarySchema>;
export type BackendQuizItem = z.infer<typeof quizItemSchema>;
export type BackendQuiz = z.infer<typeof quizSchema>;
