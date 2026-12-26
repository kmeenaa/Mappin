import type {
  Board,
  BoardSaveResult,
  Child,
  FinishSessionResult,
  HomeTask,
  LessonPublic,
  LessonStep,
  Quiz,
  QuizItem,
  Hint,
  Session,
  UnitMap,
  Forest,
  Garden,
  Village,
  Letter,
  UnitSummary,
  Utterance,
  TeacherLook,
  TutorialLesson,
  WeekPlan,
} from "@/lib/types";
import type { StudentAnimal } from "@/content/students";
import type { HeardText } from "@/lib/rules/heardText";

// A3에서 받는 선택 항목. 필수 항목(terms, childData)은 모두 켜져야 가입을 끝낼 수 있다.
export type ConsentSelections = {
  terms: boolean;
  childData: boolean;
  voice: boolean;
  research: boolean;
  friendsVisibility: boolean;
};

export type ConsentKey = keyof ConsentSelections;
// E1 "동의 관리": 동의한 내용과 날짜. terms/childData는 끌 수 없다.
export type ConsentStatus = Record<ConsentKey, { agreed: boolean; at: string }>;

// 화면은 이 인터페이스로만 데이터를 읽고 쓴다 (CLAUDE.md). mock과 http가 같은 모양으로 구현한다.
export type ApiClient = {
  getChildren(): Promise<Child[]>;
  getLessons(): Promise<LessonPublic[]>;
  /** 오늘 날짜(YYYY-MM-DD). 서버의 한국 날짜에 날짜 건너뛰기를 더한 값이라, 화면은 기기 시계 대신 이것을 쓴다 */
  getToday(childId: string): Promise<string>;
  /** B0 숲속 마을의 대단원 구역 목록 */
  getUnits(): Promise<UnitSummary[]>;
  getHomeTask(childId: string): Promise<HomeTask>;
  /** B0 오늘 할 일 카드(최대 2개) */
  getHomeTasks(childId: string): Promise<HomeTask[]>;

  /** A2: 이미 가입한 이메일이면 로그인을 안내한다 */
  checkEmailAvailable(email: string): Promise<boolean>;
  /** A4 "인증번호 받기". 실제 문자는 보내지 않는다 */
  requestPhoneCode(phone: string): Promise<void>;
  /** A4 인증번호 확인. 000000이면 항상 성공 (가짜 데이터) */
  verifyPhoneCode(code: string): Promise<{ success: boolean; expired: boolean; attemptsLeft: number }>;
  /** 가입은 A4가 끝날 때 완료된다 */
  completeSignup(input: { name: string; email: string; password: string; consents: ConsentSelections }): Promise<void>;
  login(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
  isLoggedIn(): Promise<boolean>;
  /** A0 오프닝: 끝까지 본 시각을 이 기기에서 읽고 남긴다. 서버로는 보내지 않는다 */
  getOpeningSeenAt(): Promise<string | null>;
  markOpeningSeen(): Promise<void>;
  /** A7 프로필 목록: 지금 로그인한 보호자의 아이만 */
  getMyChildren(): Promise<Child[]>;
  createChild(input: { nickname: string; teacher: TeacherLook; voiceAllowed: boolean; friendsAllowed: boolean }): Promise<Child>;
  /** A7 "아이 추가", "보호자 화면": 비밀번호를 다시 확인한다 */
  verifyGuardianPassword(password: string): Promise<boolean>;
  /** 튜토리얼 예시 수업 내용 (content/lessons/tutorial.json) */
  getTutorialLesson(): Promise<TutorialLesson>;
  /** A7-2 비밀번호 정하기: 숫자 4자리. 원본은 저장하지 않는다 */
  setChildPin(childId: string, pin: string): Promise<Child>;
  /** A7-1 비밀번호 입력: 맞는지만 알려준다 */
  verifyChildPin(childId: string, pin: string): Promise<boolean>;
  /** E1 "기기 연결 코드 받기": 6자리, 10분, 한 번만 */
  createConnectCode(childId: string): Promise<{ code: string; expiresAt: string }>;
  /** A6-1 "연결하기": 맞으면 그 아이를 이 기기의 지금 아이로 정하고 돌려준다. 틀리거나 지난 코드는 null */
  connectWithCode(code: string): Promise<Child | null>;
  /** A8 "좋아요, 시작할래요" */
  markWelcomed(childId: string): Promise<Child>;
  /** A9 "우리 반으로!": 학생 이름을 정한다. 학생은 1종 고정 */
  createStudent(childId: string, animal: StudentAnimal, name: string): Promise<Child>;
  /** A9 연습 수업이 끝났을 때 (처음 한 번만, POST /students/{id}/practice) */
  markPracticeDone(childId: string): Promise<Child>;
  /** B8 "저장": 닉네임은 1~8자, 빈 칸으로 저장할 수 없다. */
  updateNickname(childId: string, nickname: string): Promise<Child>;
  /** B8 내 학생 이름 바꾸기. 동물은 바꿀 수 없다 (제안 주소 PATCH /students/{id}/pet). */
  updateStudentName(childId: string, name: string): Promise<Child>;
  /** B1, B2에서 그 아이의 지금까지 수업을 본다 */
  getSessionsForChild(childId: string): Promise<Session[]>;
  /** A7에서 아이를 고르면, 그 뒤 화면(A8~B2)이 "지금 아이"로 안다 */
  selectChild(childId: string): Promise<void>;
  getCurrentChildId(): Promise<string | null>;

  /** 수업 만들기 (8-2 "수업 만들기, 불러오기") */
  createSession(input: { childId: string; lessonId: string }): Promise<Session>;
  /** 수업 불러오기 */
  getSession(id: string): Promise<Session>;
  /** 판서 저장. 마지막 동작 3초 뒤, 그리고 다음 단계로 갈 때 저장한다 (8-3). 응답에 coverage 포함 */
  saveBoard(sessionId: string, board: Board): Promise<BoardSaveResult>;
  /** 단계 이동 */
  setSessionStep(sessionId: string, step: LessonStep): Promise<Session>;
  /** 확인한 말 저장. 아이가 확인한 문장만 보낸다 (C3, 3-6). */
  saveUtterance(sessionId: string, utterance: Utterance): Promise<Session>;
  /**
   * 녹음을 글로 바꾼다 (POST /lessons/{id}/stt). 비슷한 소리는 words(아이가 판서에 쓴 말) 안에서만 고친다.
   * 아무 말도 안 들렸으면 빈 글을 돌려준다. 음성은 어디에도 저장하지 않는다.
   */
  transcribe(input: { sessionId: string; audio: Blob; words: string[] }): Promise<HeardText>;
  /** 수업을 끝내고 기본 문제 + 1회차 쪽지시험을 만든다 (POST /sessions/{id}/finish). */
  finishSession(sessionId: string): Promise<FinishSessionResult>;

  /** 쪽지시험/기본문제 불러오기 */
  getQuiz(id: string): Promise<Quiz>;
  /** T1, 집(8-4)에서 아이의 쪽지시험 목록을 본다. */
  getQuizzesForChild(childId: string): Promise<Quiz[]>;
  /** 시험 시작. 쪽지시험은 ~10초, 기본 문제는 빠름 (POST /quizzes/{id}/start) */
  startQuiz(quizId: string): Promise<Quiz>;
  /** 힌트 요청. step: 1=판서 다시 보기, 2=개념 설명 (POST /quiz-items/{id}/hints) */
  requestHint(itemId: string, step: 1 | 2): Promise<Hint & { hintsLeft: number }>;
  /** 다시 설명 저장 (POST /quiz-items/{id}/re-explain) */
  reExplainQuizItem(itemId: string, utterance: Utterance): Promise<QuizItem>;
  /** D4 "판서 고치기": 쪽지시험 전용 판서 사본을 저장한다 */
  saveQuizBoard(quizId: string, board: Board): Promise<BoardSaveResult>;
  /** D1 "건너뛰기": 그 시험은 다시 묻지 않는다 */
  skipQuiz(quizId: string): Promise<Quiz>;
  /** D1 "다음에 풀기" */
  postponeQuiz(quizId: string): Promise<Quiz>;
  /** 시험 끝 (POST /quizzes/{id}/finish). 기본 문제: 모두 채점해야, 쪽지시험: 언제든 */
  finishQuiz(quizId: string): Promise<Quiz & { nextQuiz?: Quiz }>;
  /** 되묻기 답 저장 (POST /quizzes/{id}/followup) */
  saveFollowup(quizId: string, utterance: Utterance): Promise<void>;
  /** T1 전용: 날짜를 건너뛴다 (8-2 "/dev/students/{id}/skip-days"). */
  devSkipDays(days: number): Promise<void>;
  /** 개발 전용: 선생님 모습과 학생 동물을 바로 바꾼다(학생을 null로 두면 아직 안 고른 상태). 가짜 API에서만 동작한다. */
  devSetCharacters(childId: string, patch: { teacher?: TeacherLook; studentAnimal?: StudentAnimal | null }): Promise<Child>;

  /** 개발 전용: 다음 편지를 오늘 도착으로 만든다(1→2→3번). 셋 다 받았으면 마지막 편지를 안 읽은 상태로 되돌린다. 가짜 API에서만 동작한다. */
  devGrantLetter(childId: string): Promise<void>;

  /** 개발 전용: 저장된 가짜 데이터를 모두 지워 처음부터 시작한다. 가짜 API에서만 동작한다. */
  devReset(): Promise<void>;

  /** B1 단원 숲: 차시별 나무 단계를 본다 (제안 주소 GET /units/{id}/map). */
  getUnitMap(childId: string, unitId: string): Promise<UnitMap>;
  /** B1 숲: 과목 하나의 모든 학기 단원과 나무 */
  getForest(childId: string, query?: { semester?: "5-1" | "5-2"; subject?: string }): Promise<Forest>;
  /** B0 학교 앞 화단 (제안 주소 GET /students/{id}/garden). */
  getGarden(childId: string): Promise<Garden>;
  /** B0 홈 마을 (뒤 숲, 화단, 등불, 게시판). 들어오면 오늘을 온 날로 저장한다 */
  getVillage(childId: string): Promise<Village>;
  /** B2 화단 물 주기. 하루 한 번이고 두 번째는 그대로 돌려준다 (제안 주소 POST /students/{id}/garden/water). */
  waterGarden(childId: string): Promise<Garden>;

  /** B5 받은 편지(도착한 것만, 날짜순) (제안 주소 GET /students/{id}/letters). */
  getLetters(childId: string): Promise<Letter[]>;
  /** B5 편지지를 닫을 때 읽음을 저장한다 (제안 주소 POST /letters/{id}/read). */
  markLetterRead(letterId: string): Promise<void>;

  /** B4 이번 주 계획. 이번 주 계획이 없으면 null (PRD 3-11). */
  getWeekPlan(childId: string): Promise<WeekPlan | null>;
  /** B1 상황 2 "이번 주 계획을 짜볼까요?": 쪽지시험을 자동으로 넣고 계획을 시작한다 (L2). */
  createWeekPlan(childId: string): Promise<WeekPlan>;
  /** L1/L4/L5: 그 날에 수업을 놓거나 쉬는 날로 두거나 비운다. 자동 쪽지시험은 옮길 수 없고, 밀린 쪽지시험만 quiz로 다시 놓는다. */
  setPlanDay(
    childId: string,
    date: string,
    item: { kind: "lesson"; lessonId: string } | { kind: "rest" } | { kind: "quiz"; quizId: string } | null,
  ): Promise<WeekPlan>;
  /** E1 "쉬는 날 허락": null을 주면 거절(그 날을 비움). */
  setRestApproval(childId: string, date: string, approval: "approved" | null): Promise<WeekPlan>;

  /** E1 동의 관리: 동의한 내용과 날짜를 본다. */
  getConsents(): Promise<ConsentStatus>;
  /** E1 "동의 관리" 켜고 끄기. voice/friendsVisibility는 그 보호자의 모든 아이에게 바로 반영된다. */
  setConsent(key: ConsentKey, agreed: boolean): Promise<ConsentStatus>;
  /** E1 "자료 삭제": 그 아이의 수업/쪽지시험/계획/화단 자료를 지운다. 아이 프로필은 남는다. 되돌릴 수 없다. */
  deleteChildData(childId: string): Promise<void>;
  /** E1 "탈퇴": 보호자와 모든 아이, 그 자료를 지운다. 되돌릴 수 없다. */
  deleteAccount(): Promise<void>;
};
