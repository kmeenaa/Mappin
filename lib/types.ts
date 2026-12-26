// docs/screens.md 8-1의 데이터 형식. 화면과 mock, 실제 백엔드가 모두 이 형식을 따른다.

import type { TeacherLook } from "@/lib/teachers";
import type { StudentAnimal } from "@/content/students";

export type LessonStep = "keywords" | "board" | "explain" | "question" | "check" | "done";
export type QuizStep = "start" | "solve" | "grade" | "reteach" | "done";
export type QuizKind = "basic" | "quiz"; // basic = 수업 직후 기본 문제(0회차), quiz = 쪽지시험(1~3회차)
export type Round = 0 | 1 | 2 | 3; // 0 = 기본 문제, 1·7·30일 뒤 쪽지시험

// 학생은 1종 고정, 이름만 정한다.
export type Student = { animal: StudentAnimal; name: string };
// A5에서 고르는 선생님(나) 캐릭터 모습. 목록과 모델 주소는 lib/teachers.ts
export type { TeacherLook };

// 튜토리얼(첫 오늘 할 일)에서 교장선생님이 시연하는 예시 수업. AI 학생 지식과 쪽지시험에 쓰지 않는다.
export type TutorialLesson = {
  title: string;
  pageRange: string;
  todayQuestion: string;
  learnToday: string;
  cards: string[]; // 시연에서 차례로 쓰는 낱말(준비가 끝났을 때의 카드)
  typingWord: string; // 입력칸에 쓰다 만 장면에 보이는 낱말(cards 중 하나)
  board: TutorialBoardData;
};

// 시연 판서. 좌표는 실제 칠판 면(624×500) 안의 카드 위치. stage는 어느 장면(TU4=4, TU5=5)에서 나타나는지.
export type TutorialBoardData = {
  cards: { text: string; x: number; y: number; stage: 4 | 5 }[];
  links: { from: string; to: string; label: string | null; stage: 4 | 5 }[]; // label이 null이면 선 위를 비워 화살표만 이어진다
  box: { name: string; cards: string[] };
  memo: { card: string; text: string };
};

export type Child = {
  id: string;
  nickname: string;
  grade: 5;
  teacher: TeacherLook;
  student: Student | null;
  // 아이 비밀번호(숫자 4자리)를 정했는지. 비밀번호와 해시는 브라우저로 보내지 않는다.
  hasPin: boolean;
  welcomedAt: string | null;
  practiceDoneAt: string | null;
  voiceAllowed: boolean;
  friendsAllowed: boolean;
};

// 브라우저로 보내도 되는 차시 내용만 담는다
export type LessonPublic = {
  id: string;
  unitTitle: string;
  title: string;
  todayQuestion: string;
  recallQuestions: string[];
  pageRange?: string;
};

// 판서 카드·상자·선 (백엔드 확정, API에서는 snake_case)
export type Card = {
  id: string;
  text: string;
  memo: string | null;
  x: number;
  y: number;
  /** 칠판에 놓았는지. 노트와 서랍의 카드는 false. 없으면 놓은 카드로 본다 */
  placed?: boolean;
};
export type Box = {
  id: string;
  name: string;
  cardIds: string[];
  x: number;
  y: number;
  w: number;
  h: number;
};
// 화살표 방향: 보낸 쪽에서 받는 쪽(->), 반대(<-), 양쪽(<->). 값이 없으면 보낸 쪽에서 받는 쪽이다.
export type LineDirection = "forward" | "backward" | "both";
export type Line = {
  id: string;
  from: string;
  to: string;
  label: string | null;
  direction?: LineDirection;
};
export type Board = {
  cards: Card[];
  boxes: Box[];
  lines: Line[];
};

// 판서 핵심 단어 확인 (PUT /sessions/{id}/board 응답에 포함)
export type BoardCoverage = {
  filled: number;
  total: number;
  needed: number;
  left: number;
  passed: boolean;
  countedIds: string[];
};

// 판서 저장 응답
export type BoardSaveResult = {
  version: number;
  changed: boolean;
  coverage: BoardCoverage;
};

// AI 학생 상태 (백엔드 확정)
export type AIState = "correct" | "confused" | "unknown" | "wrong" | "forgotten";

// 근거 (채점 결과에 포함)
export type Evidence = {
  kind: "relation" | "reason" | "wrong";
  source: "board" | "speech";
  text: string;
};

// 채점 결과 (문항의 result). 기본 문제도 쪽지시험처럼 시작할 때 시스템이 채점해서 함께 온다.
export type QuizResult = {
  attemptNo: number;
  aiCorrect: boolean;
  state: AIState;
  evidence: Evidence[];
  aiLine: string | null;
  canReExplain: boolean;
  reExplainsLeft: number;
  correctAnswer: string | null; // 객관식은 보기 번호("2")
  answerReason: string | null;
};

// 힌트 (문항별 2단계: 1=판서 다시 보기, 2=개념 설명)
export type Hint = { step: 1 | 2; text: string };

export type Utterance = {
  id: string;
  kind: "explain" | "answer" | "reteach" | "askBack";
  input: "voice" | "text";
  rawText: string;
  correctedText: string;
  confirmedText: string;
  lineId?: string;
  itemId?: string;
  createdAt: string;
};
export type StepTime = {
  step: LessonStep | QuizStep;
  startedAt: string;
  endedAt: string | null;
};

export type Session = {
  id: string;
  childId: string;
  lessonId: string;
  step: LessonStep;
  board: Board;
  coverage: BoardCoverage | null;
  utterances: Utterance[];
  stepTimes: StepTime[];
  finishedAt: string | null;
};

// 시험 문항 (기본 문제·쪽지시험 공용, 백엔드 확정)
export type QuizItemType = "multiple_choice" | "ox" | "short_answer";
export type QuizItem = {
  itemId: string;
  position: number; // 1-based
  prompt: string;
  qtype: QuizItemType;
  choices?: Record<string, string>; // {"1": "...", "2": "...", "3": "...", "4": "..."}
  attemptNo: number;
  aiAnswer: string; // 객관식은 "2", OX는 'O'|'X', 모르면 '모르겠어요'
  aiReason: string;
  result: QuizResult | null; // 기본 문제: 채점 전 null, 쪽지시험: 처음부터 있음
  hints: Hint[];
  canHint: boolean;
  hintSteps: number; // 1이면 판서 다시 보기만, 2면 개념 설명까지
};
export type Quiz = {
  id: string;
  sessionId: string;
  lessonId: string;
  roundNo: number;
  kind: QuizKind;
  dueDate: string;
  status: "scheduled" | "in_progress" | "done";
  followup: string | null; // 되묻기 문항 id
  items: QuizItem[];
};

// 수업 끝 응답 (POST /sessions/{id}/finish)
export type FinishSessionResult = {
  session: Session;
  basicQuiz: Quiz | null; // 기본 문제. 이전에 끝난 수업은 null
  quiz: Quiz; // 1회차 쪽지시험
};

export type PlanItem =
  | { kind: "lesson"; date: string; lessonId: string; done: boolean }
  | { kind: "quiz"; date: string; quizId: string; done: boolean }
  | { kind: "rest"; date: string; approval: "pending" | "approved" };
export type WeekPlan = {
  weekStart: string;
  plannedAt: string | null;
  items: PlanItem[];
};

// 단원 숲 (B1)
// B0 숲속 마을의 대단원 구역. ready가 false면 "준비 중"
export type UnitSummary = {
  id: string;
  order: number;
  title: string;
  ready: boolean;
  semester: "5-1" | "5-2";
};

// 나무 단계: 빈 땅, 새싹(수업 완료), 묘목(1일 쪽지시험 통과), 자란 나무(7일), 열매 나무(30일)
export type TreeStage = "none" | "sprout" | "sapling" | "grown" | "fruit";
export type LessonNode = {
  lessonId: string;
  order: number;
  title: string;
  tree: TreeStage;
  /** 오늘 이 나무가 한 단계 자랐는지 (마무리 화면의 자라는 장면용) */
  grewToday: boolean;
  nextQuizDate: string | null;
  /** 지금 볼 수 있는(예정일이 된) 쪽지시험. 없으면 null */
  dueQuizId: string | null;
};
export type UnitMap = {
  unitId: string;
  title: string;
  semester: "5-1" | "5-2";
  treeType: string;
  practiceDone: boolean;
  nodes: LessonNode[];
};

// 숲 (B1): 과목 하나의 길에 학기 순서대로 이어진 단원들. 잠긴 단원은 nodes가 빈 배열
export type ForestUnit = {
  unitId: string;
  order: number;
  title: string;
  semester: "5-1" | "5-2";
  locked: boolean;
  treeType: string;
  nodes: LessonNode[];
};
export type Forest = {
  subject: string;
  /** 처음 보여 줄 학기 */
  semester: "5-1" | "5-2";
  practiceDone: boolean;
  units: ForestUnit[];
  /** 처음 스크롤할 차시: 오늘 수업이나 쪽지시험이 있는 차시, 없으면 가장 최근 차시 */
  focusLessonId: string | null;
};

// 학교 앞 화단 (B0, B2). 물 준 횟수 1~7
export type FlowerStage = "seed" | "sprout" | "leaf" | "bud" | "bloom";
export type Garden = {
  current: { waterCount: number; stage: FlowerStage };
  /** 지금까지 핀 꽃과 핀 날짜 */
  bloomed: { bloomedOn: string }[];
  /** 오늘 처음 들어왔고 아직 물을 주지 않았다 */
  canWaterToday: boolean;
};

// 떠난 친구의 편지 (B5). body에는 학생 이름이 이미 들어 있다.
// B0 홈 마을 그림. 모든 과목을 함께 센다.
export type Village = {
  villageStage: 0 | 1 | 2 | 3;
  fruitTrees: number;
  litLanterns: number;
  garden: Garden;
  /** 게시판에 붙은 편지 */
  pinnedLetterIds: string[];
};

export type Letter = {
  id: string;
  no: 1 | 2 | 3;
  from: string;
  body: string;
  arrivedOn: string;
  readAt: string | null;
};

export type FriendSeat = {
  friendId: string;
  nickname: string;
  student: Student;
  online: boolean;
};
export type FriendRequest = {
  id: string;
  direction: "sent" | "received";
  status: "waiting" | "notYet" | "friends";
};

export type HomeTask =
  | { kind: "practice" }
  | { kind: "resume"; target: "session" | "quiz" | "check"; id: string; title: string }
  | { kind: "plan" }
  | { kind: "missedQuiz"; quizId: string; title: string }
  | { kind: "quiz"; quizId: string; title: string }
  | { kind: "lesson"; lessonId: string; title: string }
  | { kind: "finished" }
  | { kind: "free" };

/** 오류 응답 형식 — 서버는 {"detail": "..."} 형태로 반환 */
export type ApiErrorBody = {
  detail: string;
};
