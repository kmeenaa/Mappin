import type { AIState, Quiz, QuizItem, QuizKind, QuizResult, Round } from "@/lib/types";
import { readJson, removeJson, writeJson } from "@/lib/api/mock/storage";
import { mockNow, mockToday, toIsoDate } from "@/lib/api/mock/clock";
import { getQuizItemBank } from "@/lib/api/mock/private/quizItemBank";
import { getScriptForRound, type ScriptedItem } from "@/lib/api/mock/private/quizScript";

function quizKey(id: string) { return `mappin:quiz:${id}`; }
const QUIZ_INDEX_KEY = "mappin:quizIds";

function addDays(base: Date, days: number): string {
  const date = new Date(base);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

function readIndex(): string[] { return readJson<string[]>(QUIZ_INDEX_KEY) ?? []; }

function readAllQuizzes(): Quiz[] {
  return readIndex()
    .map((id) => readJson<Quiz>(quizKey(id)))
    .filter((quiz): quiz is Quiz => quiz !== null);
}

export function mockSaveQuiz(quiz: Quiz): Quiz {
  writeJson(quizKey(quiz.id), quiz);
  const ids = readIndex();
  if (!ids.includes(quiz.id)) writeJson(QUIZ_INDEX_KEY, [...ids, quiz.id]);
  return quiz;
}

export function mockGetQuiz(id: string): Quiz {
  const stored = readJson<Quiz>(quizKey(id));
  if (!stored) throw new Error(`알 수 없는 시험 id: ${id}`);
  return stored;
}

export function mockGetQuizzesForSession(sessionId: string): Quiz[] {
  return readAllQuizzes().filter((q) => q.sessionId === sessionId);
}

export function mockGetQuizzesForChild(_childId: string): Quiz[] {
  return readAllQuizzes();
}

// --- 문항 생성 ---

function buildAiAnswer(content: { correctAnswer: string }, script: ScriptedItem): string {
  if (script.state === "correct") return content.correctAnswer;
  if (script.state === "unknown") return "모르겠어요";
  return content.correctAnswer === "1" ? "2" : "1";
}

function buildResult(script: ScriptedItem, content: { correctAnswer: string }, aiAnswer: string, kind: QuizKind): QuizResult | null {
  if (kind === "basic") return null;
  const aiCorrect = aiAnswer === content.correctAnswer;
  return {
    attemptNo: 0,
    mark: null,
    aiCorrect,
    markCorrect: null,
    state: script.state,
    evidence: [{ kind: "relation", source: "speech", text: "선생님이 그렇게 알려 줬어요" }],
    aiLine: null,
    canReExplain: !aiCorrect,
    reExplainsLeft: 2,
    correctAnswer: aiCorrect ? content.correctAnswer : null,
    answerReason: null,
  };
}

function buildItems(lessonId: string, roundNo: Round, kind: QuizKind): QuizItem[] {
  const bank = getQuizItemBank(lessonId);
  const script = getScriptForRound(roundNo);
  const count = kind === "basic" ? 3 : 5;

  return Array.from({ length: count }, (_, i) => {
    const content = bank[i % bank.length];
    const s = script[i % script.length];
    const aiAnswer = buildAiAnswer(content, s);
    return {
      itemId: crypto.randomUUID(),
      position: i + 1,
      prompt: content.prompt,
      qtype: content.qtype,
      choices: content.choices,
      attemptNo: 0,
      aiAnswer,
      aiReason: "선생님이 그렇게 알려 줬어요.",
      result: buildResult(s, content, aiAnswer, kind),
      hints: [],
      canHint: s.state !== "correct",
      hintSteps: 1,
    };
  });
}

// 수업 끝: 기본 문제(0회차) + 1회차 쪽지시험. 이미 만든 적 있으면 다시 만들지 않는다.
export function mockCreateQuizzesForSession(input: { sessionId: string; lessonId: string }): { basicQuiz: Quiz; quiz: Quiz } {
  const existing = mockGetQuizzesForSession(input.sessionId);
  const existingBasic = existing.find((q) => q.kind === "basic");
  const existingQuiz = existing.find((q) => q.kind === "quiz" && q.roundNo === 1);
  if (existingBasic && existingQuiz) return { basicQuiz: existingBasic, quiz: existingQuiz };

  const now = mockNow();
  const today = toIsoDate(now);

  const basicQuiz: Quiz = {
    id: crypto.randomUUID(),
    sessionId: input.sessionId,
    lessonId: input.lessonId,
    roundNo: 0,
    kind: "basic",
    dueDate: today,
    status: "scheduled",
    followup: null,
    items: buildItems(input.lessonId, 0, "basic"),
  };
  mockSaveQuiz(basicQuiz);

  const quiz: Quiz = {
    id: crypto.randomUUID(),
    sessionId: input.sessionId,
    lessonId: input.lessonId,
    roundNo: 1,
    kind: "quiz",
    dueDate: addDays(now, 1),
    status: "scheduled",
    followup: null,
    items: buildItems(input.lessonId, 1, "quiz"),
  };
  mockSaveQuiz(quiz);

  return { basicQuiz, quiz };
}

export function mockDeleteQuizzesForChild(_childId: string): void {
  const ids = readIndex();
  for (const id of ids) {
    removeJson(quizKey(id));
  }
  writeJson(QUIZ_INDEX_KEY, []);
}
