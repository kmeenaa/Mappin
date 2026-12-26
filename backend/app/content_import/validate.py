"""시트에서 읽은 행을 DB에 넣을 모양으로 바꾸고, 실수를 찾아냅니다.

- 오류(error): 이대로 넣으면 서비스가 잘못 동작하는 것. 하나라도 있으면 DB에 넣지 않습니다.
- 확인 필요(warning): 넣을 수는 있지만 사람이 한 번 봐야 하는 것 (권장 개수 부족, 누설 의심 등).
- '1 차시' 메모에 '작성 예시'가 있는 차시는 다른 탭의 줄까지 통째로 건너뜁니다.
"""

import re
from dataclasses import dataclass, field
from typing import Any

from app.content_import.reader import Row
from app.models.enums import QuestionPurpose, QuestionType, Speaker
from app.stt import KeywordForms, usable_sound_alikes

QTYPE_MAP = {"객관식": QuestionType.MULTIPLE_CHOICE, "단답형": QuestionType.SHORT_ANSWER, "OX": QuestionType.OX}
SPEAKER_MAP = {"안내자": Speaker.GUIDE, "AI 학생": Speaker.STUDENT}
# '용도' 칸. 띄어쓰기는 무시합니다 ("쪽지 시험" = "쪽지시험").
PURPOSE_MAP = {"쪽지시험": QuestionPurpose.QUIZ, "기본문제": QuestionPurpose.BASIC}
CHOICE_KEYS = ("1", "2", "3", "4")
HINT_SLOT = "{단어}"
# '1 차시' 메모에 이 말이 있으면 작성 예시 차시로 보고 DB에 넣지 않습니다 (시트 '0 안내').
EXAMPLE_MARK = "작성 예시"
NO_VALUE = {"-", "–", "—", "없음"}  # 칸을 일부러 비웠다는 표시
# 'AI 학생의 틀린 답'이 이 말이면 AI 학생이 답은 고르지 못하고 틀린 이유만 말합니다.
# 저장은 app.quiz.speaker.DONT_KNOW와 같은 말로 합니다 (여기서 불러오면 --dry-run에 DB 설정이 필요해짐).
DONT_KNOW_WORDS = {"모름", "모르겠어요", "모르겠음"}
DONT_KNOW = "모르겠어요"


def _nospace(text: str) -> str:
    return "".join(text.split())

ID_PATTERNS = {
    "lesson": re.compile(r"^C\d+$"),
    "relation": re.compile(r"^R\d+$"),
    "question": re.compile(r"^Q\d+$"),
    "misconception": re.compile(r"^M\d+$"),
}

# 시트 '0 안내'에 적힌 차시 하나의 권장 분량
RECOMMENDED = {
    "keyword": (8, 12, "핵심 단어", "8~12개"),
    "relation": (8, 10, "정답 관계", "8~10개"),
    "question": (10, None, "쪽지 시험 문항", "최소 10개 (15개 권장)"),
    "basic": (3, 3, "기본 문제", "3개"),
}


@dataclass
class Issue:
    level: str  # "error" | "warning"
    where: str
    message: str


@dataclass
class ContentBundle:
    """DB에 넣을 준비가 끝난 데이터. 각 항목은 테이블 컬럼 이름을 키로 갖는 dict입니다."""

    lessons: list[dict] = field(default_factory=list)
    keywords: list[dict] = field(default_factory=list)
    relations: list[dict] = field(default_factory=list)
    questions: list[dict] = field(default_factory=list)
    question_relations: list[dict] = field(default_factory=list)
    misconceptions: list[dict] = field(default_factory=list)
    fixed_lines: list[dict] = field(default_factory=list)
    skipped_lessons: list[str] = field(default_factory=list)  # 작성 예시라 넣지 않은 차시

    @property
    def lesson_ids(self) -> list[str]:
        return [lesson["id"] for lesson in self.lessons]


@dataclass
class ValidationResult:
    bundle: ContentBundle
    issues: list[Issue]

    @property
    def errors(self) -> list[Issue]:
        return [i for i in self.issues if i.level == "error"]

    @property
    def warnings(self) -> list[Issue]:
        return [i for i in self.issues if i.level == "warning"]


def _ig(word: str) -> str:
    """앞말의 받침에 맞는 조사 '이'/'가'. 예: 문항이, 관계가, R1이, Q2가"""
    last = str(word).strip("'\" ")[-1:] or "가"
    code = ord(last) - 0xAC00
    if 0 <= code < 11172:
        return "이" if code % 28 else "가"
    if last.isdigit():
        return "이" if last in "013678" else "가"  # 영·일·삼·육·칠·팔
    return "이" if last.upper() in "LMNR" else "가"  # 엘·엠·엔·알


# ---------- 값 다듬기 ----------


def _text(value: Any) -> str | None:
    """숫자 칸도 글자로 바꿉니다. 엑셀은 3을 3.0으로 주기도 해서 정수면 소수점을 뗍니다."""
    if value is None:
        return None
    if isinstance(value, bool):
        return "O" if value else "X"
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    text = str(value).strip()
    return text or None


def _split_list(value: Any) -> list[str]:
    """'쌀, 벼이삭, 벼들' → ['쌀', '벼이삭', '벼들'] (중복 제거, 순서 유지)"""
    text = _text(value)
    if not text:
        return []
    items = [part.strip() for part in re.split(r"[,，、]", text)]
    return list(dict.fromkeys(item for item in items if item))


def _split_ids(value: Any) -> list[str]:
    """'R1, R2 R3' → ['R1', 'R2', 'R3']. '-'는 '없음'으로 봅니다."""
    text = _text(value)
    if not text:
        return []
    parts = (part.upper() for part in re.split(r"[\s,，、]+", text) if part)
    return list(dict.fromkeys(part for part in parts if part not in NO_VALUE))


_JOSA = "은는이가을를와과에의도로만"


def _mentions(sentence: str, word: str) -> bool:
    """문장에 핵심 단어가 들어 있는지. 한 글자 단어(이, 코, 뇌)는 다른 말의 일부(이어진, 코끼리)가
    아니라 낱말로 쓰였을 때만 셉니다. 뒤에 조사 한 글자는 붙어도 됩니다 (뇌를, 코에서)."""
    if len(word) > 1:
        return word in sentence
    pattern = rf"(?<![가-힣]){re.escape(word)}(?:[{_JOSA}](?:서)?)?(?![가-힣])"
    return re.search(pattern, sentence) is not None


def _purpose(value: Any) -> QuestionPurpose | None:
    text = _text(value)
    return PURPOSE_MAP.get("".join(text.split())) if text else None


def _int(value: Any) -> int | None:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, float) and value.is_integer():
        return int(value)
    text = _text(value)
    return int(text) if text and text.isdigit() else None


class _Checker:
    def __init__(self) -> None:
        self.issues: list[Issue] = []

    def error(self, where: str, message: str) -> None:
        self.issues.append(Issue("error", where, message))

    def warn(self, where: str, message: str) -> None:
        self.issues.append(Issue("warning", where, message))

    def require(self, row: Row, labels: dict[str, str]) -> bool:
        """필수 칸이 비었으면 오류를 남기고 False."""
        empty = [label for key, label in labels.items() if _text(row.values.get(key)) is None]
        for label in empty:
            self.error(row.where(), f"'{label}' 칸이 비어 있습니다.")
        return not empty

    def check_id(self, row: Row, kind: str, value: str, label: str) -> None:
        if not ID_PATTERNS[kind].match(value):
            example = {"lesson": "C1", "relation": "R1", "question": "Q1", "misconception": "M1"}[kind]
            self.warn(row.where(), f"{label} '{value}'{_ig(value)} 정해진 모양({example}처럼)과 다릅니다.")


# ---------- 탭별 변환 ----------


def validate(sheets: dict[str, list[Row]]) -> ValidationResult:
    c = _Checker()
    b = ContentBundle()

    # 1 차시
    for row in sheets["1 차시"]:
        v = row.values
        if not c.require(row, {"id": "차시ID", "unit_name": "단원명", "lesson_no": "차시 번호",
                               "title": "차시 제목 (팀용)", "today_question": "오늘의 질문"}):
            continue
        lesson_id = _text(v["id"]).upper()
        if lesson_id in {x["id"] for x in b.lessons} or lesson_id in b.skipped_lessons:
            c.error(row.where(), f"차시ID '{lesson_id}'{_ig(lesson_id)} 두 번 나옵니다.")
            continue
        if EXAMPLE_MARK in (_text(v["memo"]) or ""):
            b.skipped_lessons.append(lesson_id)  # 다른 탭의 이 차시 줄도 함께 건너뜁니다
            continue
        c.check_id(row, "lesson", lesson_id, "차시ID")
        lesson_no = _int(v["lesson_no"])
        if lesson_no is None:
            c.error(row.where(), f"'차시 번호'는 숫자여야 합니다. (지금: {v['lesson_no']})")
            continue
        recalls = [q for q in (_text(v["recall_1"]), _text(v["recall_2"]), _text(v["recall_3"])) if q]
        if not recalls:
            c.warn(row.where(), "떠올리기 질문이 하나도 없습니다.")
        b.lessons.append({
            "id": lesson_id,
            "unit_name": _text(v["unit_name"]),
            "lesson_no": lesson_no,
            "title": _text(v["title"]),
            "today_question": _text(v["today_question"]),
            "recall_questions": recalls,
            "standard_code": _text(v["standard_code"]),
            "source_ref": _text(v["source_ref"]),
            "author": _text(v["author"]),
            "memo": _text(v["memo"]),
        })
    lesson_ids = set(b.lesson_ids)
    skipped = set(b.skipped_lessons)

    def lesson_of(row: Row) -> str | None:
        """줄의 차시ID. 작성 예시 차시의 줄이면 None (조용히 건너뜀)."""
        lesson_id = _text(row.values["lesson_id"]).upper()
        if lesson_id in skipped:
            return None
        if lesson_id not in lesson_ids:
            c.error(row.where(), f"차시ID '{lesson_id}'{_ig(lesson_id)} '1 차시' 탭에 없습니다.")
            return None
        return lesson_id

    # 2 핵심 단어
    keyword_forms: dict[str, set[str]] = {lid: set() for lid in lesson_ids}  # 차시별 단어+다른 표현
    standard_words: dict[str, list[str]] = {lid: [] for lid in lesson_ids}  # 차시별 표준 단어
    # 띄어쓰기를 뺀 단어·다른 표현 → 표준 단어 ("펌프작용" → "펌프 작용")
    to_standard: dict[str, dict[str, str]] = {lid: {} for lid in lesson_ids}
    for row in sheets["2 핵심 단어"]:
        v = row.values
        if not c.require(row, {"lesson_id": "차시ID", "word": "핵심 단어 (표준)"}):
            continue
        lesson_id = lesson_of(row)
        word = _text(v["word"])
        if lesson_id is None:
            continue
        if word in standard_words[lesson_id]:
            c.error(row.where(), f"'{word}'{_ig(word)} {lesson_id}에 두 번 나옵니다.")
            continue
        aliases = _split_list(v["aliases"])
        standard_words[lesson_id].append(word)
        keyword_forms[lesson_id].update([word, *aliases])
        for form in (*aliases, word):  # 표준 단어가 다른 단어의 다른 표현과 겹치면 표준 단어가 이깁니다
            to_standard[lesson_id][_nospace(form)] = word
        b.keywords.append({
            "lesson_id": lesson_id,
            "word": word,
            "aliases": aliases,
            "sound_alikes": _split_list(v["sound_alikes"]),
            "confusables": _split_list(v["confusables"]),
            "memo": _text(v["memo"]),
        })

    # 잘못 들릴 수 있는 말 중 음성 보정에 쓰지 않는 것 (흔한 말, 핵심 단어와 같은 말, 두 단어에 적힌 말)
    for lesson_id in lesson_ids:
        forms = [KeywordForms(k["word"], tuple(k["aliases"]), tuple(k["sound_alikes"]))
                 for k in b.keywords if k["lesson_id"] == lesson_id]
        for message in usable_sound_alikes(forms)[1]:
            c.warn(f"[2 핵심 단어] {lesson_id} 잘못 들릴 수 있는 말", message)

    # 3 정답 관계
    relation_lesson: dict[str, str] = {}
    for row in sheets["3 정답 관계"]:
        v = row.values
        if not c.require(row, {"id": "관계ID", "lesson_id": "차시ID", "word_a": "단어 A",
                               "word_b": "단어 B", "relation_text": "관계", "reason_text": "이유"}):
            continue
        rel_id = _text(v["id"]).upper()
        if rel_id in relation_lesson:
            c.error(row.where(), f"관계ID '{rel_id}'{_ig(rel_id)} 두 번 나옵니다. 차시가 달라도 번호는 겹치면 안 됩니다.")
            continue
        lesson_id = lesson_of(row)
        if lesson_id is None:
            continue
        c.check_id(row, "relation", rel_id, "관계ID")
        for key, label in (("word_a", "단어 A"), ("word_b", "단어 B")):
            word = _text(v[key])
            if word not in keyword_forms[lesson_id]:
                c.warn(row.where(), f"{label} '{word}'{_ig(word)} {lesson_id}의 핵심 단어(다른 표현 포함)에 없습니다.")
        if _text(v["reason_text"]) == _text(v["relation_text"]):
            c.warn(row.where(), "'이유'가 '관계'와 같습니다. 이유는 왜 그런지를 써야 합니다.")
        relation_lesson[rel_id] = lesson_id
        b.relations.append({
            "id": rel_id,
            "lesson_id": lesson_id,
            "word_a": _text(v["word_a"]),
            "word_b": _text(v["word_b"]),
            "relation_text": _text(v["relation_text"]),
            "reason_text": _text(v["reason_text"]),
            "line_label_example": _text(v["line_label_example"]),
        })

    # 4 문항
    question_lesson: dict[str, str] = {}
    question_info: dict[str, dict] = {}  # 오개념 검사에 씁니다
    skipped_questions: set[str] = set()  # 작성 예시 차시의 문항
    for row in sheets["4 문항"]:
        v = row.values
        if not c.require(row, {"id": "문항ID", "lesson_id": "차시ID", "prompt": "지문", "answer": "정답",
                               "answer_reason": "정답 이유", "qtype": "문항 유형"}):
            continue
        q_id = _text(v["id"]).upper()
        if q_id in question_lesson or q_id in skipped_questions:
            c.error(row.where(), f"문항ID '{q_id}'{_ig(q_id)} 두 번 나옵니다.")
            continue
        if _text(v["lesson_id"]).upper() in skipped:
            skipped_questions.add(q_id)
            continue
        lesson_id = lesson_of(row)
        if lesson_id is None:
            continue
        c.check_id(row, "question", q_id, "문항ID")

        ok = True
        qtype = QTYPE_MAP.get(_text(v["qtype"]))
        if qtype is None:
            c.error(row.where(), f"'문항 유형'은 객관식, 단답형, OX 중 하나여야 합니다. (지금: {v['qtype']})")
            ok = False

        purpose = _purpose(v["purpose"])
        if purpose is None:
            if _text(v["purpose"]) is None:
                c.warn(row.where(), "'용도'가 비어 있어 쪽지 시험 문항으로 넣습니다.")
                purpose = QuestionPurpose.QUIZ
            else:
                c.error(row.where(), f"'용도'는 쪽지 시험 또는 기본 문제여야 합니다. (지금: {v['purpose']})")
                ok = False

        answer = _text(v["answer"])
        choices = {k: _text(v[f"choice_{k}"]) for k in CHOICE_KEYS if _text(v[f"choice_{k}"])}
        if qtype == QuestionType.MULTIPLE_CHOICE:
            if len(choices) < 2:
                c.error(row.where(), "객관식인데 선택지가 2개보다 적습니다.")
                ok = False
            elif answer not in choices:
                c.error(row.where(), f"객관식 정답은 채워진 선택지 기호({', '.join(choices)}) 중 하나여야 합니다. (지금: {answer})")
                ok = False
        else:
            if choices:
                c.warn(row.where(), "객관식이 아닌데 선택지가 있습니다. 선택지는 넣지 않습니다.")
            choices = {}
        if qtype == QuestionType.OX:
            answer = answer.upper()
            if answer not in {"O", "X"}:
                c.error(row.where(), f"OX 문항의 정답은 O 또는 X여야 합니다. (지금: {v['answer']})")
                ok = False

        # 비워 두면 이유까지 물음. X는 관계만 말해도 맞음
        reason_mark = (_text(v["reason_needed"]) or "O").upper()
        if reason_mark not in {"O", "X"}:
            c.error(row.where(), f"'이유 필요'는 O, X 또는 빈칸이어야 합니다. (지금: {v['reason_needed']})")
            ok = False

        rel_ids = _split_ids(v["relation_ids"])
        if not rel_ids:
            # 쪽지 시험도 기본 문제도 AI 학생이 풉니다. 아이가 이 관계를 가르쳤는지로 AI 학생의 답이 정해집니다.
            c.error(row.where(), "'필요한 관계 (관계ID)'가 비어 있습니다. AI 학생이 풀려면 관계가 있어야 합니다.")
            ok = False
        for rel_id in rel_ids:
            if rel_id not in relation_lesson:
                c.error(row.where(), f"필요한 관계 '{rel_id}'{_ig(rel_id)} '3 정답 관계' 탭에 없습니다.")
                ok = False
            elif relation_lesson[rel_id] != lesson_id:
                c.error(row.where(), f"필요한 관계 '{rel_id}'는 {relation_lesson[rel_id]}의 관계입니다. 같은 차시의 관계만 쓸 수 있습니다.")
                ok = False

        hint = _text(v["hint_template"])
        hint_keyword = _text(v["hint_keyword"])
        if hint_keyword:
            # 다른 표현이나 띄어쓰기만 다른 꼴로 적었으면 표준 단어로 바꿔 저장합니다.
            hint_keyword = to_standard[lesson_id].get(_nospace(hint_keyword), hint_keyword)
        if hint is None:
            c.warn(row.where(), "힌트 문장이 비어 있습니다.")
        if hint and HINT_SLOT in hint:
            if not hint_keyword:
                c.error(row.where(), f"힌트 문장에 {HINT_SLOT}가 있는데 '힌트가 짚을 단어'가 비어 있습니다.")
                ok = False
            elif hint_keyword not in standard_words[lesson_id]:
                c.error(row.where(), f"힌트가 짚을 단어 '{hint_keyword}'{_ig(hint_keyword)} {lesson_id}의 핵심 단어(표준)에 없습니다.")
                ok = False
        elif hint_keyword:
            c.warn(row.where(), f"'힌트가 짚을 단어'가 있는데 힌트 문장에 {HINT_SLOT} 자리가 없습니다.")

        if not ok:
            continue
        question_lesson[q_id] = lesson_id
        question_info[q_id] = {"qtype": qtype, "answer": answer, "choices": choices, "purpose": purpose}
        b.questions.append({
            "id": q_id,
            "lesson_id": lesson_id,
            "prompt": _text(v["prompt"]),
            "answer": answer,
            "answer_reason": _text(v["answer_reason"]),
            "qtype": qtype,
            "purpose": purpose,
            "choices": choices or None,
            "hint_template": hint,
            "hint_keyword": hint_keyword,
            "concept_explanation": _text(v["concept_explanation"]),
            "reason_needed": reason_mark == "O",
        })
        b.question_relations.extend({"question_id": q_id, "relation_id": r} for r in rel_ids)

    # 5 흔한 오개념
    # 쪽지시험 문항만 셉니다. 오개념은 AI 학생이 '잊었을 때' 말할 오답이라 기본 문제에는 쓰이지 않습니다.
    misconception_count: dict[str, int] = {
        q: 0 for q, info in question_info.items() if info["purpose"] == QuestionPurpose.QUIZ
    }
    seen_misconceptions: set[str] = set()
    for row in sheets["5 흔한 오개념"]:
        v = row.values
        if not c.require(row, {"id": "오개념ID", "question_id": "문항ID", "belief": "아이들이 자주 하는 틀린 생각",
                               "wrong_answer": "AI 학생의 틀린 답", "wrong_reason": "AI 학생이 말할 틀린 이유"}):
            continue
        m_id = _text(v["id"]).upper()
        q_id = _text(v["question_id"]).upper()
        if m_id in seen_misconceptions:
            c.error(row.where(), f"오개념ID '{m_id}'{_ig(m_id)} 두 번 나옵니다.")
            continue
        seen_misconceptions.add(m_id)
        if q_id in skipped_questions:
            continue
        if q_id not in question_lesson:
            c.error(row.where(), f"문항ID '{q_id}'{_ig(q_id)} '4 문항' 탭에 없거나, 그 문항에 오류가 있습니다.")
            continue
        c.check_id(row, "misconception", m_id, "오개념ID")

        # AI 학생이 이 답을 그대로 말하므로, 문항 유형에 맞는 오답이어야 합니다.
        # 맞지 않으면 이 줄만 빼고 알립니다. 오개념은 '잊음'에만 쓰여서 시트 전체를 막을 일은 아닙니다.
        info = question_info[q_id]
        wrong = _text(v["wrong_answer"])
        skip_note = "이 오개념은 넣지 않습니다."
        if wrong in DONT_KNOW_WORDS:
            wrong = DONT_KNOW
        elif info["qtype"] == QuestionType.MULTIPLE_CHOICE and wrong not in info["choices"]:
            c.warn(row.where(), f"{q_id}는 객관식이라 'AI 학생의 틀린 답'은 선택지 번호({', '.join(info['choices'])}) 하나나 '모름'이어야 합니다. (지금: {wrong}) {skip_note}")
            continue
        elif info["qtype"] == QuestionType.OX and wrong.upper() not in {"O", "X"}:
            c.warn(row.where(), f"{q_id}는 OX 문항이라 'AI 학생의 틀린 답'은 O, X, '모름' 중 하나여야 합니다. (지금: {wrong}) {skip_note}")
            continue
        elif info["qtype"] == QuestionType.OX:
            wrong = wrong.upper()
        if _nospace(wrong) == _nospace(info["answer"]):
            c.warn(row.where(), f"'AI 학생의 틀린 답'이 {q_id}의 정답({info['answer']})과 같습니다. {skip_note}")
            continue

        if q_id in misconception_count:
            misconception_count[q_id] += 1
        b.misconceptions.append({
            "id": m_id,
            "question_id": q_id,
            "belief": _text(v["belief"]),
            "wrong_answer": wrong,
            "wrong_reason": _text(v["wrong_reason"]),
            "memo": _text(v["memo"]),
        })
    for q_id, count in misconception_count.items():
        if count == 0:
            c.warn(f"[4 문항] {q_id}", "흔한 오개념이 하나도 없습니다. AI 학생이 잊었을 때 쓸 오답이 없어 이 문항은 잊지 않습니다.")

    # 6 고정 문장
    seen_lines: set[tuple[str, str]] = set()
    for row in sheets["6 고정 문장"]:
        v = row.values
        if not c.require(row, {"speaker": "화자", "situation": "상황", "step": "단계", "text": "문장"}):
            continue
        speaker = SPEAKER_MAP.get(_text(v["speaker"]))
        if speaker is None:
            c.error(row.where(), f"'화자'는 안내자 또는 AI 학생이어야 합니다. (지금: {v['speaker']})")
            continue
        key = (_text(v["situation"]), _text(v["step"]))
        if key in seen_lines:
            c.error(row.where(), f"상황 '{key[0]}' / 단계 '{key[1]}' 문장이 두 번 나옵니다.")
            continue
        seen_lines.add(key)
        b.fixed_lines.append({
            "speaker": speaker,
            "situation": key[0],
            "step": key[1],
            "text": _text(v["text"]),
            "slot_desc": _text(v["slot_desc"]),
            "prd_ref": _text(v["prd_ref"]),
        })

    # 차시별 분량과 핵심 단어 누설
    for lesson in b.lessons:
        lid = lesson["id"]
        counts = {
            "keyword": len(standard_words[lid]),
            "relation": sum(1 for r in relation_lesson.values() if r == lid),
            "question": sum(1 for q in b.questions if q["lesson_id"] == lid and q["purpose"] == QuestionPurpose.QUIZ),
            "basic": sum(1 for q in b.questions if q["lesson_id"] == lid and q["purpose"] == QuestionPurpose.BASIC),
        }
        for kind, (low, high, label, text) in RECOMMENDED.items():
            n = counts[kind]
            if n < low or (high is not None and n > high):
                c.warn(f"[{lid}]", f"{label}{_ig(label)} {n}개입니다. 권장 분량은 {text}입니다.")
        no_concept = [q["id"] for q in b.questions if q["lesson_id"] == lid and not q["concept_explanation"]]
        if no_concept:
            c.warn(f"[{lid}]", f"'힌트 문장 2'(힌트 2단계, 개념 설명)가 빈 문항이 {len(no_concept)}개입니다. "
                               "다시 설명할 때 아이가 1단계 힌트까지만 볼 수 있습니다.")

        # 아이가 먼저 말하기 전에는 핵심 단어를 쓰지 않습니다 (시트 '0 안내' 7행).
        spoken = [("오늘의 질문", lesson["today_question"])]
        spoken += [(f"떠올리기 질문 {i}", q) for i, q in enumerate(lesson["recall_questions"], 1)]
        spoken += [(f"{q['id']} 힌트 문장", q["hint_template"].replace(HINT_SLOT, ""))
                   for q in b.questions if q["lesson_id"] == lid and q["hint_template"]]
        for label, sentence in spoken:
            leaked = [w for w in standard_words[lid] if _mentions(sentence, w)]
            if leaked:
                c.warn(f"[{lid}] {label}", f"핵심 단어 {', '.join(leaked)}{_ig(leaked[-1])} 들어 있는 것 같습니다. 정답이 드러나지 않는지 확인해 주세요.")

    if not b.lessons:
        c.error("[1 차시]", "차시가 하나도 없습니다.")

    return ValidationResult(bundle=b, issues=c.issues)
