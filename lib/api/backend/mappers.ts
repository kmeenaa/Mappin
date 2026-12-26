// 백엔드 JSON(snake_case, 숫자 id)과 화면이 쓰는 모양(lib/types.ts, 글자 id)을 서로 바꾼다.

import { childSchema } from "@/lib/api/contract";
import type { Board, BoardCoverage, BoardSaveResult, Child, LessonStep, Quiz, QuizItem, Session, Utterance } from "@/lib/types";
import type {
  BackendBoard,
  BackendBoardSaved,
  BackendChild,
  BackendCoverage,
  BackendExplanation,
  BackendQuiz,
  BackendQuizItem,
  BackendQuizSummary,
  BackendSessionDetail,
} from "@/lib/api/backend/schemas";

// 백엔드의 pet(가르치는 AI 학생)이 화면의 student다. 선생님 모습과 동물이 화면이 아는 값인지도 확인한다.
export function toChild(child: BackendChild): Child {
  return childSchema.parse({
    id: String(child.id),
    nickname: child.nickname,
    grade: child.grade,
    teacher: child.teacher,
    student: child.pet,
    hasPin: child.has_pin,
    welcomedAt: child.welcomed_at,
    practiceDoneAt: child.practice_done_at,
    voiceAllowed: child.voice_allowed,
    friendsAllowed: child.friends_allowed,
  });
}

// 백엔드는 선을 from → to(forward) 아니면 양쪽(both)으로 읽는다. 그래서 반대 방향 화살표는 양 끝을 바꿔 보낸다.
export function toBackendBoard(board: Board): BackendBoard {
  return {
    cards: board.cards.map(({ id, text, memo, x, y, placed = true }) => ({ id, text, memo, x, y, placed })),
    boxes: board.boxes.map(({ id, name, cardIds, x, y, w, h }) => ({ id, name, card_ids: cardIds, x, y, w, h })),
    lines: board.lines.map(({ id, from, to, label, direction }) =>
      direction === "backward"
        ? { id, from: to, to: from, label, direction: "forward" as const }
        : { id, from, to, label, direction: direction ?? "forward" },
    ),
  };
}

export function fromBackendBoard(board: BackendBoard): Board {
  return {
    cards: board.cards,
    boxes: board.boxes.map(({ card_ids, name, ...box }) => ({ ...box, name: name ?? "", cardIds: card_ids })),
    lines: board.lines,
  };
}

function toCoverage({ counted_ids, ...rest }: BackendCoverage): BoardCoverage {
  return { ...rest, countedIds: counted_ids };
}

export function toBoardSaveResult(saved: BackendBoardSaved): BoardSaveResult {
  return { ...saved, coverage: toCoverage(saved.coverage) };
}

function toUtterance(e: BackendExplanation): Utterance {
  return {
    id: String(e.id),
    kind: e.line_id ? "answer" : "explain",
    input: e.input_type,
    rawText: e.raw_text ?? e.final_text,
    correctedText: e.corrected_text ?? e.final_text,
    confirmedText: e.final_text,
    ...(e.line_id ? { lineId: e.line_id } : {}),
    createdAt: e.created_at,
  };
}

// 백엔드는 수업 단계를 저장하지 않는다. 이 기기에 적어 둔 단계가 없으면(노트에서 나감, 다른 기기에서 이어 하기) 한 일로 짐작한다.
// 노트에 쓴 단어도 카드로 저장되므로(placed: false), 칠판에 놓은 카드가 있어야 판서 단계로 본다.
function guessStep(detail: BackendSessionDetail): LessonStep {
  if (detail.session.status === "done") return "done";
  if (detail.explanations.length > 0) return "explain";
  if (detail.board?.data.cards.some((card) => card.placed !== false)) return "board";
  return "keywords";
}

export function toSession(
  detail: BackendSessionDetail,
  context: { childId: string; lessonId: string; step: LessonStep | null },
): Session {
  return {
    id: String(detail.session.id),
    childId: context.childId,
    lessonId: context.lessonId,
    step: context.step ?? guessStep(detail),
    board: detail.board ? fromBackendBoard(detail.board.data) : { cards: [], boxes: [], lines: [] },
    coverage: toCoverage(detail.coverage),
    utterances: detail.explanations.map(toUtterance),
    stepTimes: [],
    finishedAt: detail.session.finished_at,
  };
}

// 객관식 정답은 번호("1")로 온다. 아이에게는 번호가 아니라 보기 글을 보여준다.
function correctAnswerText({ choices, result }: BackendQuizItem): string | null {
  const answer = result.correct_answer;
  return answer === null ? null : (choices?.[answer] ?? answer);
}

export function toQuizItem(item: BackendQuizItem): QuizItem {
  const { result } = item;
  return {
    itemId: String(item.item_id),
    position: item.position,
    prompt: item.prompt,
    qtype: item.qtype,
    choices: item.choices ?? undefined,
    attemptNo: item.attempt_no,
    aiAnswer: item.ai_answer,
    aiReason: item.ai_reason,
    result: {
      attemptNo: result.attempt_no,
      aiCorrect: result.ai_correct,
      state: result.state,
      evidence: result.evidence,
      aiLine: result.ai_line,
      canReExplain: result.can_re_explain,
      reExplainsLeft: result.re_explains_left,
      correctAnswer: correctAnswerText(item),
      answerReason: result.answer_reason,
    },
    hints: item.hints,
    canHint: item.can_hint,
    hintSteps: item.hint_steps,
  };
}

/** 문항 없이 일정만 있는 시험. 목록과 예약된 시험에 쓴다. */
export function toQuizSummary(quiz: BackendQuizSummary, lessonId: string): Quiz {
  return {
    id: String(quiz.quiz_id),
    sessionId: String(quiz.session_id),
    lessonId,
    roundNo: quiz.round_no,
    kind: quiz.kind,
    dueDate: quiz.due_date,
    status: quiz.status === "skipped" ? "done" : quiz.status, // 화면에서는 건너뛴 시험도 더 볼 것이 없는 시험이다
    followup: null,
    items: [],
  };
}

export function toQuiz(quiz: BackendQuiz, lessonId: string): Quiz {
  return {
    ...toQuizSummary(quiz, lessonId),
    followup: quiz.followup && !quiz.followup.answered ? String(quiz.followup.item_id) : null,
    items: quiz.items.map(toQuizItem),
  };
}
