"""① 관계표 읽기: 팀 콘텐츠 엑셀(시트 1~4)을 읽어 차시별 문항과 정답 관계를 돌려줍니다.

엑셀 경로는 --xlsx 또는 환경 변수 MAPPIN_CONTENT_XLSX. 저장소에는 넣지 않습니다 (팀 초안이라 계속 바뀜).
"""

import os
import re
from dataclasses import dataclass
from pathlib import Path

from app.content_import.reader import read_workbook
from app.content_import.validate import validate
from app.judging.rules import RelationInfo

EVAL_LESSONS = ("C1",)  # 평가 차시: 훈련·검증에 절대 쓰지 않음
TRAIN_LESSONS = ("C2", "C3", "C4", "C5", "C6", "C8")
VAL_LESSONS = ("C7",)  # 앞 차시를 묶는 종합 차시라 응용을 보기 좋음

# C2~C8의 관계 칸에 쓰는 짧은 이름 (finder-v4 프롬프트에서 뜻을 설명함)
KINDS = ("소속", "기능", "이동", "통과", "흡수", "배출", "운반", "생산", "저장", "(+)", "(−)")
DIRECTED = ("이동", "통과", "흡수", "배출", "운반", "생산", "저장", "(+)", "(−)")  # 방향을 바꾸면 틀리는 관계


@dataclass(frozen=True)
class Question:
    id: str
    lesson_id: str
    prompt: str
    relations: tuple[RelationInfo, ...]


@dataclass(frozen=True)
class Content:
    questions: dict[str, Question]
    keywords: dict[str, list[str]]  # 차시 → 그 차시의 핵심 단어와 다른 표현
    banned: frozenset[str]  # 평가 차시의 단어: 훈련 데이터에 나오면 안 됨

    def lesson_questions(self, lessons: tuple[str, ...]) -> list[Question]:
        return [q for q in self.questions.values() if q.lesson_id in lessons and q.relations]


def kind(relation: RelationInfo) -> str:
    """관계 종류. C1처럼 문장으로 된 관계는 '문장'."""
    text = relation.relation.strip().replace("-", "−")
    return text if text in KINDS else "문장"


def has_reverse(relation: RelationInfo, others: list[RelationInfo]) -> bool:
    """같은 차시에 반대 방향 관계가 정답으로 따로 있는지 (예: 호흡의 들숨·날숨 이동). 있으면 방향 바꾸기 함정을 쓰지 않음."""
    return any(o.word_a == relation.word_b and o.word_b == relation.word_a and kind(o) == kind(relation) for o in others)


def default_xlsx() -> Path:
    path = os.environ.get("MAPPIN_CONTENT_XLSX") or str(Path.home() / "Downloads" / "Mappin 단원·문항 데이터 양식.xlsx")
    return Path(path)


def load(xlsx: str | Path | None = None) -> Content:
    result = validate(read_workbook(xlsx or default_xlsx()))
    if result.errors:
        raise SystemExit(f"콘텐츠 시트 오류 {len(result.errors)}건: 먼저 python -m app.content_import --dry-run 으로 고쳐 주세요.")
    bundle = result.bundle
    relations = {
        r["id"]: RelationInfo(r["id"], r["word_a"], r["word_b"], r["relation_text"], r["reason_text"])
        for r in bundle.relations
    }
    by_question: dict[str, list[RelationInfo]] = {}
    for link in bundle.question_relations:
        relation = relations[link["relation_id"]]
        if "메모" in relation.relation:  # 카드 메모(R52, R55)는 관계가 아님
            continue
        by_question.setdefault(link["question_id"], []).append(relation)
    questions = {
        q["id"]: Question(q["id"], q["lesson_id"], q.get("prompt") or "",
                          tuple(sorted(by_question.get(q["id"], []), key=lambda r: int(r.id[1:]))))
        for q in bundle.questions
    }
    keywords: dict[str, list[str]] = {}
    for k in bundle.keywords:
        keywords.setdefault(k["lesson_id"], []).extend([k["word"], *(k.get("aliases") or [])])
    return Content(questions, keywords, BANNED)


# 평가 차시(C1 먹이 사슬)의 단어. '양분·영양'은 C3·C4의 '영양소'와 겹쳐서 넣지 않음.
BANNED = frozenset({"벼", "쌀", "메뚜기", "개구리", "뱀", "구렁이", "매", "생산자", "소비자", "먹이 사슬", "먹이사슬", "먹고 먹히"})
_PARTICLE = "(?:[은는이가을를도의에와과랑만한]|에게|한테|이랑|들|$|[^가-힣])"


def banned_words(text: str) -> list[str]:
    """글에 나온 평가 차시 단어. 한 글자 단어는 뒤에 조사나 끝이 올 때만 셈 ('매일', '벼락'은 아님)."""
    found = []
    for word in BANNED:
        if len(word) >= 2:
            if word in text:
                found.append(word)
        elif re.search(rf"(?<![가-힣]){word}{_PARTICLE}", text):
            found.append(word)
    return found
