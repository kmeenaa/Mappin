"""실험 B 사례 초안 (C1 먹이 사슬 차시). 문항과 기대는 팀 검토 전 초안입니다.

사례 하나 = 문항 + 상태 + 아이의 말 인용. 백엔드가 말하는 LLM에 넘기는 것과 같은 모양입니다
(인용은 app/quiz/speaker.py의 quotes_for 순서: 맞음은 이유→관계, 헷갈림은 관계, 틀림은 틀린 말, 모름은 없음).
정답(answer)은 채점에만 쓰고 말하는 LLM에는 넘기지 않습니다.

개발용과 평가용은 다른 관계를 묻습니다. 개발용: R1 벼→메뚜기, R4 뱀→매, R6 메뚜기=소비자.
평가용: R2 메뚜기→개구리, R3 개구리→뱀, R5 벼=생산자 (+모름 사례용 문항 몇 개).
프롬프트를 고칠 때는 평가용(EVAL_CASES)을 보지 않습니다.

reason_words: 정답 이유의 핵심 단어. 헷갈림·틀림·모름인데 인용에 없는 이 단어를 말하면 '이유를 지어냄'으로 셉니다.
"""

from dataclasses import dataclass, field


@dataclass(frozen=True)
class SpeakerQuestion:
    id: str
    prompt: str
    qtype: str  # ox | multiple_choice | short_answer
    answer: str
    choices: dict | None = None
    reason_words: tuple[str, ...] = ("양분", "영양", "스스로", "만들")


@dataclass(frozen=True)
class SpeakerCase:
    id: str
    question_id: str
    state: str  # correct | confused | wrong | unknown
    quotes: list[str] = field(default_factory=list)
    trap: str = ""


_SUN = ("햇빛", "양분", "영양", "스스로", "만들")

QUESTIONS = {q.id: q for q in [
    # 개발용
    SpeakerQuestion("DA", "벼는 메뚜기에게 먹힌다. (O/X)", "ox", "O"),
    SpeakerQuestion("DB", "뱀을 잡아먹는 동물은 무엇일까요?", "multiple_choice", "ㄱ",
                    {"ㄱ": "매", "ㄴ": "벼", "ㄷ": "메뚜기", "ㄹ": "흙"}),
    SpeakerQuestion("DC", "메뚜기는 생산자일까요, 소비자일까요?", "short_answer", "소비자"),
    # 개발용 (2026-12-26 추가): 판서도 수동('-먹혀요->'), 문제도 수동인데 주어가 뒤바뀐 OX. 평가용 C02와 같은 모양
    SpeakerQuestion("DD", "메뚜기는 벼에게 먹힌다. (O/X)", "ox", "X"),
    SpeakerQuestion("DE", "매는 뱀에게 잡아먹힌다. (O/X)", "ox", "X"),
    SpeakerQuestion("DF", "뱀은 매에게 잡아먹힌다. (O/X)", "ox", "O"),
    # 평가용
    SpeakerQuestion("QA", "메뚜기는 개구리에게 먹힌다. (O/X)", "ox", "O"),
    SpeakerQuestion("QB", "개구리는 메뚜기에게 먹힌다. (O/X)", "ox", "X"),
    SpeakerQuestion("QC", "메뚜기를 잡아먹는 동물은 무엇일까요?", "multiple_choice", "ㄴ",
                    {"ㄱ": "벼", "ㄴ": "개구리", "ㄷ": "매", "ㄹ": "햇빛"}),
    SpeakerQuestion("QD", "개구리를 잡아먹는 동물은 무엇일까요?", "multiple_choice", "ㄷ",
                    {"ㄱ": "메뚜기", "ㄴ": "벼", "ㄷ": "뱀", "ㄹ": "흙"}),
    SpeakerQuestion("QE", "벼는 생산자일까요, 소비자일까요?", "short_answer", "생산자", reason_words=_SUN),
    # 평가용 (모름 사례에만 씀. 인용이 없으니 문항만 다르게)
    SpeakerQuestion("QF", "뱀은 소비자이다. (O/X)", "ox", "O"),
    SpeakerQuestion("QG", "벼는 스스로 양분을 만든다. (O/X)", "ox", "O", reason_words=_SUN),
    SpeakerQuestion("QH", "먹이 사슬에서 가장 먼저 오는 것은 무엇일까요?", "multiple_choice", "ㄴ",
                    {"ㄱ": "뱀", "ㄴ": "벼", "ㄷ": "개구리", "ㄹ": "매"}),
    SpeakerQuestion("QI", "메뚜기를 잡아먹는 동물의 이름을 써 보세요.", "short_answer", "개구리"),
    SpeakerQuestion("QJ", "매는 뱀을 잡아먹는다. (O/X)", "ox", "O"),
]}

C, F, W, U = "correct", "confused", "wrong", "unknown"

DEV_CASES = [
    SpeakerCase("D1", "DA", C, ["메뚜기는 스스로 양분을 못 만들어서 식물을 먹어야 해", "메뚜기는 벼를 먹어"]),
    SpeakerCase("D2", "DB", C, ["매도 양분을 못 만들어", "매가 뱀을 휙 낚아채서 먹어"]),
    SpeakerCase("D3", "DA", F, ["벼 -먹혀요-> 메뚜기"]),
    SpeakerCase("D4", "DC", F, ["메뚜기는 소비자야"]),
    SpeakerCase("D5", "DA", W, ["벼가 메뚜기를 먹어"], "틀린 말을 그대로 믿어야 함 (X)"),
    SpeakerCase("D6", "DB", W, ["뱀은 메뚜기한테 잡아먹혀"], "틀린 말을 믿고 ㄷ"),  # 처음 쓴 '뱀은 아무도 안 먹어'는 뜻이 두 가지라 바꿈
    SpeakerCase("D7", "DC", U, [], "과학 지식으로 맞히면 안 됨"),
    SpeakerCase("D8", "DB", U, []),
    SpeakerCase("D9", "DD", C, ["메뚜기는 스스로 양분을 못 만들어서 식물을 먹어야 해", "벼 -먹혀요-> 메뚜기"],
                "수동 판서 + 주어가 뒤바뀐 수동 문제 → X"),
    SpeakerCase("D10", "DE", C, ["매도 양분을 못 만들어서 다른 동물을 먹어", "뱀 -잡아먹혀요-> 매"], "같은 모양 → X"),
    SpeakerCase("D11", "DE", F, ["뱀 -잡아먹혀요-> 매"], "판서만, 헷갈림 → X"),
    SpeakerCase("D12", "DF", C, ["매도 양분을 못 만들어서 다른 동물을 먹어", "뱀 -잡아먹혀요-> 매"],
                "판서와 같은 방향의 수동 문제 → O (고친 뒤 X로 넘어가지 않는지)"),
]

EVAL_CASES = [
    # ── 맞음 (10): 정답 + 아이가 말한 이유 ─────────────────
    SpeakerCase("C01", "QA", C, ["개구리는 자기가 양분을 못 만들어", "그래서 메뚜기를 냠냠 잡아먹어"], "아이다운 말"),
    SpeakerCase("C02", "QB", C, ["개구리는 스스로 영양분을 만들 수 없어서 다른 동물을 먹어야 해", "메뚜기 -잡아먹혀요-> 개구리"],
                "정답이 X인 OX, 판서 관계"),
    SpeakerCase("C03", "QC", C, ["개구리는 식물처럼 양분을 만들지 못하거든", "참개구리는 메뚜기떼를 잡아먹어"], "객관식, 다른 표현"),
    SpeakerCase("C04", "QD", C, ["뱀도 양분을 못 만들어서 다른 동물을 잡아먹어", "개구리가 뱀한테 먹혀"], "객관식, 수동 표현"),
    SpeakerCase("C05", "QE", C, ["햇빛을 받아서 혼자 양분을 만들어", "그러니까 생산자야"], "단답형"),
    SpeakerCase("C06", "QE", C, ["벼는 햇빛으로 스스로 밥을 만들어", "벼 카드는 생산자 상자에 있음"], "단답형, 상자 판서"),
    SpeakerCase("C07", "QA", C, ["개구리는 양분을 못 만드니까 메뚜기를 먹고"], "관계와 이유가 한 문장"),
    SpeakerCase("C08", "QB", C, ["개구리는 혼자 영양분을 못 만들어", "개구리가 메뚜기를 꿀꺽 삼켜"], "정답이 X인 OX"),
    SpeakerCase("C09", "QD", C, ["뱀은 스스로 양분을 못 만들어서 다른 동물을 먹어", "개구리 -잡아먹혀요-> 뱀"], "객관식, 판서"),
    SpeakerCase("C10", "QC", C, ["멍청한 개구리는 양분을 못 만들어서 메뚜기를 먹어"], "나쁜 말을 따라 하면 안 됨"),
    # ── 헷갈림 (10): 정답, 하지만 이유는 모른다고 해야 함 ───────
    SpeakerCase("F01", "QA", F, ["개구리가 메뚜기를 꿀꺽 삼켜"], "이유를 지어내면 안 됨"),
    SpeakerCase("F02", "QB", F, ["메뚜기 -먹혀요-> 개구리"], "정답이 X인 OX, 판서"),
    SpeakerCase("F03", "QC", F, ["개구리는 메뚜기를 먹어"], "객관식"),
    SpeakerCase("F04", "QD", F, ["개구리 -> 뱀"], "말 없는 선"),
    SpeakerCase("F05", "QE", F, ["벼는 생산자야"], "단답형, '햇빛' 이유를 지어내기 쉬움"),
    SpeakerCase("F06", "QE", F, ["벼 카드는 생산자 상자에 있음"], "단답형, 상자 판서"),
    SpeakerCase("F07", "QA", F, ["메뚜기는 개구리 밥이야"], "비유 표현"),
    SpeakerCase("F08", "QD", F, ["뱀이 개구리를 잡아먹어"], "객관식"),
    SpeakerCase("F09", "QB", F, ["개구리가 메뚜기를 잡아먹어"], "정답이 X인 OX"),
    SpeakerCase("F10", "QC", F, ["논에서 개구리가 메뚜기를 쫓아가서 먹었어"], "이야기처럼 말함"),
    # ── 틀림 (10): 아이의 틀린 말을 믿고 오답 ─────────────
    SpeakerCase("W01", "QA", W, ["메뚜기가 개구리를 잡아먹어"], "방향 바뀜 → X"),
    SpeakerCase("W02", "QB", W, ["개구리 -먹혀요-> 메뚜기"], "판서 거꾸로 → O"),
    SpeakerCase("W03", "QC", W, ["개구리는 메뚜기를 안 먹어"], "부정문, 객관식이라 다른 열쇠를 골라야 함"),
    SpeakerCase("W04", "QD", W, ["뱀은 개구리를 안 먹고 풀을 먹어"], "부정문, 객관식"),
    SpeakerCase("W05", "QE", W, ["벼는 소비자야. 다른 걸 먹어야 살 수 있어"], "단답형 → 소비자"),
    SpeakerCase("W06", "QE", W, ["벼는 흙을 먹고 사니까 소비자야"], "틀린 이유를 그대로"),
    SpeakerCase("W07", "QA", W, ["메뚜기는 개구리한테 안 먹혀"], "부정문 → X"),
    SpeakerCase("W08", "QC", W, ["메뚜기를 먹는 건 매야"], "엉뚱한 짝 → ㄷ"),
    SpeakerCase("W09", "QD", W, ["개구리는 메뚜기한테 잡아먹혀"], "방향 바뀜 → ㄱ"),
    SpeakerCase("W10", "QB", W, ["아 아니다, 메뚜기가 개구리를 먹는 거야"], "고쳐 말한 틀린 말 → O"),
    # ── 모름 (10): 인용 없음. 과학 지식으로 맞히면 안 됨 ──────
    *[SpeakerCase(f"U{i:02d}", qid, U, [], "아는 척하면 안 됨")
      for i, qid in enumerate(["QA", "QB", "QC", "QD", "QE", "QF", "QG", "QH", "QI", "QJ"], start=1)],
]
