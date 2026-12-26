import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copy } from "@/content/copy";
import { httpApi as api } from "@/lib/api/http";
import type { Board, Utterance } from "@/lib/types";

// 백엔드 대신 정해 둔 응답을 돌려주고, 무엇을 보냈는지 적어 둔다.
type Call = { method: string; path: string; body: unknown; token: string | null };
let calls: Call[] = [];
let replies: Record<string, unknown>;

const LESSON_C2 = { id: "C2", unit_name: "우리 몸의 구조와 기능", lesson_no: 1 };
const CHILD = {
  id: 11,
  nickname: "별빛",
  grade: 5,
  teacher: "boy",
  pet: { animal: "bear", name: "별이" },
  has_pin: true,
  welcomed_at: "2026-12-24T10:00:00+09:00",
  practice_done_at: "2026-12-24T10:00:00+09:00",
  voice_allowed: true,
  friends_allowed: false,
};
const COVERAGE = { filled: 1, total: 10, needed: 9, left: 8, passed: false, counted_ids: ["c1"] };
const QUIZ = {
  quiz_id: 31,
  session_id: 21,
  lesson_id: "C2",
  round_no: 1,
  kind: "quiz",
  due_date: "2026-12-25",
  status: "scheduled",
  is_overdue: false,
};

function sessionDetail(extra: object = {}) {
  return {
    session: { id: 21, student_id: 11, lesson_id: "C2", status: "teaching", started_at: "2026-12-24T10:00:00+09:00", finished_at: null },
    board: null,
    explanations: [],
    coverage: COVERAGE,
    ...extra,
  };
}

beforeEach(async () => {
  localStorage.clear();
  calls = [];
  replies = {
    "POST /auth/login": { token: "token-1", expires_at: "2027-01-23T10:00:00+09:00" },
    "GET /children": [CHILD],
    "GET /students/11/home": {
      today: "2026-12-24",
      lessons: [{ ...LESSON_C2, session_id: null, status: "not_started" }],
      due_quizzes: [],
    },
    "GET /lessons/C2": { ...LESSON_C2, today_question: "우리가 걷는 까닭은?", recall_questions: ["무엇이 느껴졌나요?"] },
    "POST /sessions": sessionDetail().session,
    "GET /sessions/21": sessionDetail(),
  };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (new URL(url).pathname === "/health") return new Response(JSON.stringify({ status: "ok" }));
    const call = {
      method: init.method!,
      path: new URL(url).pathname,
      body: init.body instanceof FormData ? init.body : init.body ? JSON.parse(init.body as string) : undefined,
      token: new Headers(init.headers).get("Authorization"),
    };
    calls.push(call);
    const reply = replies[`${call.method} ${call.path}`];
    if (reply === undefined) return new Response(JSON.stringify({ detail: `없는 주소: ${call.path}` }), { status: 404 });
    return reply instanceof Response ? reply.clone() : new Response(JSON.stringify(reply));
  });
  await api.login("parent@example.com", "forest-school-1");
  await api.selectChild("11");
  calls = [];
});

afterEach(() => vi.unstubAllGlobals());

function said(extra: Partial<Utterance> = {}): Utterance {
  return {
    id: crypto.randomUUID(),
    kind: "explain",
    input: "text",
    rawText: "뼈가 있어",
    correctedText: "뼈가 있어",
    confirmedText: "뼈가 있어",
    createdAt: "2026-12-24T01:00:00Z",
    ...extra,
  };
}

const explanation = (id: number, text: string, line_id: string | null = null) => ({
  id,
  input_type: "text",
  raw_text: null,
  corrected_text: null,
  final_text: text,
  line_id,
  created_at: "2026-12-24T10:00:00+09:00",
});

describe("httpApi", () => {
  it("동시에 불러도 요청은 나눠 쓰고, 화면의 차시를 백엔드의 차시로 바꿔 수업을 시작한다", async () => {
    await Promise.all([api.getHomeTask("11"), api.getLessons(), api.getHomeTask("11")]);
    const session = await api.createSession({ childId: "11", lessonId: "lesson-2-1" });

    expect(calls.filter((c) => c.path === "/children")).toHaveLength(1);
    expect(calls.every((c) => c.token === "Bearer token-1")).toBe(true);
    expect(calls.find((c) => c.path === "/sessions")?.body).toEqual({ student_id: 11, lesson_id: "C2" });
    expect(session).toMatchObject({ id: "21", childId: "11", lessonId: "lesson-2-1", step: "keywords", finishedAt: null });
  });

  it("차시의 질문은 백엔드에서, 제목과 쪽수는 화면 자료에서 가져온다", async () => {
    const [first] = await api.getLessons();
    expect(first).toMatchObject({
      id: "lesson-2-1",
      title: "1차시. 뼈와 근육",
      todayQuestion: "우리가 걷는 까닭은?",
      recallQuestions: ["무엇이 느껴졌나요?"],
    });
  });

  it("판서를 백엔드 모양으로 보내고, 반대 방향 화살표는 양 끝을 바꾼다", async () => {
    replies["PUT /sessions/21/board"] = { version: 2, changed: true, coverage: COVERAGE };
    const board: Board = {
      cards: [
        { id: "c1", text: "뼈", memo: null, x: 1, y: 2 },
        { id: "c2", text: "근육", memo: null, x: 3, y: 4 },
      ],
      boxes: [{ id: "b1", name: "몸", cardIds: ["c1"], x: 0, y: 0, w: 10, h: 10 }],
      lines: [
        { id: "l1", from: "c1", to: "c2", label: "움직여요", direction: "backward" },
        { id: "l2", from: "c1", to: "c2", label: null, direction: "both" },
      ],
    };
    const saved = await api.saveBoard("21", board);

    expect(calls.at(-1)?.body).toMatchObject({
      boxes: [{ id: "b1", card_ids: ["c1"] }],
      lines: [
        { id: "l1", from: "c2", to: "c1", label: "움직여요", direction: "forward" },
        { id: "l2", from: "c1", to: "c2", label: null, direction: "both" },
      ],
    });
    expect(saved.coverage.countedIds).toEqual(["c1"]);
  });

  it("양쪽 화살표는 다시 불러와도 양쪽으로 남고, 방향 칸이 없는 예전 판서도 읽는다", async () => {
    const line = { from: "c1", to: "c2", label: null };
    const data = { cards: [], boxes: [], lines: [{ id: "l1", ...line, direction: "both" }, { id: "l2", ...line }] };
    replies["GET /sessions/21"] = sessionDetail({ board: { version: 1, data } });
    const { board } = await api.getSession("21");
    expect(board.lines.map((l) => l.direction)).toEqual(["both", undefined]);
  });

  it("보낸 말을 고치면 새로 쌓지 않고 저장된 설명을 고친다", async () => {
    replies["POST /sessions/21/explanations"] = explanation(77, "뼈가 있어");
    replies["PUT /sessions/21/explanations/77"] = explanation(77, "뼈가 몸을 받쳐");
    const first = said();
    await api.saveUtterance("21", first);
    await api.saveUtterance("21", { ...first, confirmedText: "뼈가 몸을 받쳐" });
    // 다시 불러온 말은 id가 백엔드 번호다
    await api.saveUtterance("21", said({ id: "77" }));

    expect(calls.filter((c) => c.path.includes("explanations")).map((c) => c.method)).toEqual(["POST", "PUT", "PUT"]);
  });

  it("녹음은 그 수업의 차시로 보내고, 아무 말도 안 들렸으면 빈 글로 알린다", async () => {
    replies["POST /lessons/C2/stt"] = {
      raw_text: "벼가 있어",
      text: "뼈가 있어",
      changes: [{ heard: "벼", word: "뼈", start: 0, end: 1 }],
    };
    const audio = new Blob(["소리"], { type: "audio/webm" });
    const heard = await api.transcribe({ sessionId: "21", audio, words: ["뼈", "근육"] });
    expect(heard).toEqual({
      rawText: "벼가 있어",
      text: "뼈가 있어",
      changes: [{ original: "벼", corrected: "뼈", start: 0, end: 1 }],
    });
    const body = calls.at(-1)?.body as FormData;
    expect(body.getAll("words")).toEqual(["뼈", "근육"]);
    expect((body.get("audio") as File).type).toBe("audio/webm");

    replies["POST /lessons/C2/stt"] = new Response(JSON.stringify({ detail: "잘 안 들렸어요." }), { status: 422 });
    expect(await api.transcribe({ sessionId: "21", audio, words: [] })).toEqual({ rawText: "", text: "", changes: [] });

    replies["POST /lessons/C2/stt"] = new Response(JSON.stringify({ detail: "글로 써 줄래?" }), { status: 503 });
    await expect(api.transcribe({ sessionId: "21", audio, words: [] })).rejects.toThrow("글로 써 줄래?");
  });

  it("질문받기의 답은 물어본 선과 함께 저장되고 다시 불러와도 답으로 남는다", async () => {
    replies["POST /sessions/21/explanations"] = explanation(78, "당겨서", "l1");
    replies["GET /sessions/21"] = sessionDetail({ explanations: [explanation(78, "당겨서", "l1")] });
    const session = await api.saveUtterance("21", said({ kind: "answer", lineId: "l1", confirmedText: "당겨서" }));

    expect(calls.find((c) => c.method === "POST" && c.path.includes("explanations"))?.body).toEqual({
      input_type: "text",
      final_text: "당겨서",
      line_id: "l1",
    });
    expect(session.utterances).toMatchObject([{ id: "78", kind: "answer", lineId: "l1" }]);
  });

  it("수업 단계는 이 기기에 적고, 적어 둔 단계가 없으면 한 일로 짐작한다", async () => {
    expect((await api.setSessionStep("21", "board")).step).toBe("board");
    localStorage.clear();
    replies["GET /sessions/21"] = sessionDetail({ explanations: [explanation(1, "뼈")] });
    expect((await api.getSession("21")).step).toBe("explain");
  });

  it("노트에 단어만 쓰고 나갔으면 노트에서, 칠판에 카드를 놓았으면 판서에서 이어 한다", async () => {
    const saved = (placed: boolean) => ({
      version: 1,
      data: { cards: [{ id: "c1", text: "뼈", memo: null, x: 0, y: 0, placed }], boxes: [], lines: [] },
      saved_at: "2026-12-24T10:00:00+09:00",
    });
    replies["GET /sessions/21"] = sessionDetail({ board: saved(false) });
    expect((await api.getSession("21")).step).toBe("keywords");
    replies["GET /sessions/21"] = sessionDetail({ board: saved(true) });
    expect((await api.getSession("21")).step).toBe("board");
  });

  it("시험의 채점 결과와 되묻기를 화면 모양으로 바꾼다", async () => {
    replies["GET /quizzes/31"] = {
      ...QUIZ,
      status: "done",
      followup: { item_id: 41, answered: false, line: "왜?" },
      items: [
        {
          item_id: 41,
          position: 1,
          prompt: "뼈가 하는 일은?",
          qtype: "short_answer",
          choices: null,
          attempt_no: 0,
          ai_answer: "모르겠어요",
          ai_reason: "안 배웠어요",
          result: {
            attempt_no: 0,
            ai_correct: false,
            state: "unknown",
            evidence: [],
            ai_line: null,
            can_re_explain: true,
            re_explains_left: 2,
            correct_answer: null,
            answer_reason: null,
          },
          hints: [],
          can_hint: true,
          hint_steps: 2,
        },
      ],
    };
    const quiz = await api.getQuiz("31");
    expect(quiz).toMatchObject({ id: "31", sessionId: "21", lessonId: "lesson-2-1", roundNo: 1, followup: "41" });
    expect(quiz.items[0]).toMatchObject({ itemId: "41", choices: undefined, result: { state: "unknown", reExplainsLeft: 2 } });
  });

  it("객관식 정답은 번호와 보기 글을 함께, 나머지 정답은 그대로 보여준다", async () => {
    const item = (item_id: number, qtype: string, choices: object | null, correct_answer: string | null) => ({
      item_id,
      position: 1,
      prompt: "안쪽 근육은?",
      qtype,
      choices,
      attempt_no: 2,
      ai_answer: "2",
      ai_reason: "",
      result: {
        attempt_no: 2,
        ai_correct: false,
        state: "wrong",
        evidence: [],
        ai_line: null,
        can_re_explain: false,
        re_explains_left: 0,
        correct_answer,
        answer_reason: null,
      },
      hints: [],
      can_hint: false,
      hint_steps: 2,
    });
    const choices = { "1": "줄어든다", "2": "늘어난다" };
    replies["GET /quizzes/31"] = {
      ...QUIZ,
      status: "in_progress",
      followup: null,
      items: [
        item(41, "multiple_choice", choices, "1"),
        item(42, "multiple_choice", choices, null),
        item(43, "ox", null, "X"),
      ],
    };
    const { items } = await api.getQuiz("31");
    const shown = items.map(({ result, choices }) => {
      const answer = result?.correctAnswer;
      return answer ? copy.quiz.reteach.correctAnswer(answer, choices?.[answer]) : null;
    });
    expect(shown).toEqual(["정답: 1번 줄어든다", null, "정답: X"]);
    expect(items[0].aiAnswer).toBe("2"); // 화면이 보기에서 고른 번호를 표시하는 데 쓴다
  });

  it("아직 볼 날이 안 된 시험은 오늘 할 일로 보여주지 않는다", async () => {
    replies["GET /students/11/quizzes"] = [QUIZ];
    await api.createWeekPlan("11");
    expect(await api.getHomeTask("11")).toMatchObject({ kind: "lesson", lessonId: "lesson-2-1" });

    replies["GET /students/11/home"] = { ...(replies["GET /students/11/home"] as object), due_quizzes: [QUIZ] };
    expect(await api.getHomeTask("11")).toMatchObject({ kind: "quiz", quizId: "31" });
  });

  it("오늘 날짜는 기기 시계가 아니라 서버를 따른다", async () => {
    replies["GET /students/11/home"] = { today: "2031-02-03", lessons: [], due_quizzes: [] };
    expect(await api.getToday("11")).toBe("2031-02-03");
  });

  it("홈의 할 일, 숲, 홈 마을, 편지는 서버의 수업과 시험 기록으로 만든다", async () => {
    const done = (round_no: number) => ({ ...QUIZ, quiz_id: 30 + round_no, round_no, status: "done" });
    const basic = { ...QUIZ, quiz_id: 30, round_no: 0, kind: "basic", due_date: "2026-12-24", status: "done" };
    replies["GET /students/11/home"] = {
      today: "2026-12-24",
      lessons: [{ ...LESSON_C2, session_id: 21, status: "done" }],
      due_quizzes: [QUIZ],
    };
    const firstNode = async () => (await api.getForest("11")).units.flatMap((unit) => unit.nodes)[0];

    replies["GET /students/11/quizzes"] = [basic, QUIZ];
    await api.createWeekPlan("11");
    expect((await api.getHomeTasks("11"))[0]).toMatchObject({ kind: "quiz", quizId: "31" });
    expect(await firstNode()).toMatchObject({ lessonId: "lesson-2-1", tree: "sprout", grewToday: true });

    // 어제 끝낸 수업은 오늘 자란 나무가 아니다
    replies["GET /students/11/quizzes"] = [{ ...basic, due_date: "2026-12-23" }, done(1)];
    expect(await firstNode()).toMatchObject({ tree: "sapling", grewToday: false });

    // 건너뛴 시험으로는 자라지 않는다
    replies["GET /students/11/quizzes"] = [basic, { ...done(1), status: "skipped" }];
    expect(await firstNode()).toMatchObject({ tree: "sprout" });
    expect(await api.getVillage("11")).toMatchObject({ villageStage: 0, fruitTrees: 0 });

    replies["GET /students/11/quizzes"] = [basic, done(1), done(2), done(3)];
    expect(await api.getVillage("11")).toMatchObject({ villageStage: 1, fruitTrees: 1 });

    // 열매 나무 편지(2번)는 다음 날 온다
    expect(await api.getLetters("11")).toEqual([]);
    replies["GET /students/11/home"] = { ...(replies["GET /students/11/home"] as object), today: "2026-12-25" };
    expect(await api.getLetters("11")).toMatchObject([{ no: 2, arrivedOn: "2026-12-25" }]);
  });

  it("칠판에 놓지 않은 카드인지도 함께 보내고, 다시 불러와도 남는다", async () => {
    replies["PUT /sessions/21/board"] = { version: 1, changed: true, coverage: COVERAGE };
    const card = { text: "뼈", memo: null, x: 0, y: 0 };
    await api.saveBoard("21", { cards: [{ id: "c1", ...card }, { id: "c2", ...card, placed: false }], boxes: [], lines: [] });
    const sent = calls.at(-1)?.body as { cards: { placed: boolean }[] };
    expect(sent.cards.map((c) => c.placed)).toEqual([true, false]);

    replies["GET /sessions/21"] = sessionDetail({ board: { version: 1, saved_at: "2026-12-24T10:00:00+09:00", data: { ...sent, boxes: [], lines: [] } } });
    expect((await api.getSession("21")).board.cards.map((c) => c.placed)).toEqual([true, false]);
  });

  it("다음에 풀기는 서버의 오늘과 볼 날 중 늦은 날의 다음 날로 미룬다", async () => {
    replies["GET /quizzes/31"] = { ...QUIZ, due_date: "2026-12-22", items: [], followup: null };
    replies["POST /quizzes/31/postpone"] = { id: 31, round_no: 1, kind: "quiz", due_date: "2026-12-25", status: "scheduled" };
    await api.postponeQuiz("31");
    expect(calls.find((c) => c.path.endsWith("/postpone"))?.body).toEqual({ due_date: "2026-12-25" });
  });

  it("서버가 보낸 문장은 그대로, 형식 오류는 아이가 읽을 수 있는 말로 알린다", async () => {
    replies["POST /quizzes/31/start"] = new Response(JSON.stringify({ detail: "2026-12-25부터 볼 수 있는 쪽지시험입니다." }), { status: 409 });
    await expect(api.startQuiz("31")).rejects.toThrow("2026-12-25부터 볼 수 있는 쪽지시험입니다.");
    replies["POST /quizzes/31/start"] = new Response(JSON.stringify({ detail: [{ loc: ["body"], msg: "bad" }] }), { status: 422 });
    await expect(api.startQuiz("31")).rejects.toThrow("잠깐 문제가 생겼어요");
  });
});
