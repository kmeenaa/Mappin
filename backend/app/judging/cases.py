"""시트 7 '검증 사례'를 읽어 판정 규칙에 넣어 보고, 기대 상태와 같은지 확인합니다.

시트 칸을 이렇게 읽습니다.
- 판서의 선: "벼 -먹혀요-> 메뚜기, 메뚜기 -> 개구리" (쉼표로 구분, 끝의 괄호 설명은 무시)
  "(선 없음, 카드만 있음)"처럼 괄호로 시작하면 선이 없는 판서입니다.
- 아이의 설명: 앞에 "(V4의 설명 뒤에 다시 설명)"이 있으면 V4의 설명을 먼저 한 것으로 봅니다.
- 바꾸는 방법이 "잊은 문항…"이면 판서와 예전 설명은 빼고 그 설명만 봅니다 (PRD 4-2).
- 기대 상태가 "잊음"인 사례는 판정이 아니라 망각 규칙이 정하므로 건너뜁니다.
"""

import re
from dataclasses import dataclass, field, replace
from datetime import datetime, timedelta, timezone
from pathlib import Path

from openpyxl import load_workbook

from app.content_import.validate import ContentBundle
from app.judging.finder import Finder, KeywordFinder
from app.judging.rules import Evaluation, RelationInfo, evaluate
from app.judging.statements import (
    Statement,
    board_statements,
    explanation_statement,
    in_order,
)
from app.models.enums import JudgementState

SHEET = "7 검증 사례"
COLUMNS = {
    "사례ID": "id",
    "문항ID": "question_id",
    "바꾸는 방법": "method",
    "기대 상태": "expected",
    "판서의 선": "lines",
    "아이의 설명": "explanation",
    "근거가 될 아이의 말": "evidence",
    "헷갈리기 쉬운 유형": "trap",
    "메모": "memo",
}
STATE_NAMES = {
    "맞음": JudgementState.CORRECT,
    "헷갈림": JudgementState.CONFUSED,
    "모름": JudgementState.UNKNOWN,
    "틀림": JudgementState.WRONG,
}
KOREAN = {v: k for k, v in STATE_NAMES.items()}

_T0 = datetime(2026, 1, 1, tzinfo=timezone.utc)
_LINE = re.compile(r"^\s*(.+?)\s*-(?:(.*?)-)?>\s*(.+?)\s*$")
_PREFIX = re.compile(r"^\s*\((.*?)\)\s*(.*)$", re.S)


@dataclass
class Case:
    id: str
    question_id: str
    method: str = ""
    expected: str = ""
    lines: str = ""
    explanation: str = ""
    evidence: str = ""
    trap: str = ""
    memo: str = ""


@dataclass
class CaseResult:
    case: Case
    expected: JudgementState | None
    got: JudgementState | None
    evaluation: Evaluation | None = None
    note: str = ""

    @property
    def skipped(self) -> bool:
        return self.expected is None or self.got is None

    @property
    def ok(self) -> bool:
        return not self.skipped and self.expected == self.got


@dataclass
class LessonContent:
    """판정에 필요한 콘텐츠 (시트 2~4)"""

    relations_by_question: dict[str, list[RelationInfo]]
    word_terms: dict[str, list[str]]
    pairs: list[tuple[str, str]] = field(default_factory=list)

    @property
    def keyword_terms(self) -> set[str]:
        return {t for word, aliases in self.word_terms.items() for t in (word, *aliases)}

    def finder(self) -> Finder:
        return KeywordFinder(self.word_terms, self.pairs)

    @classmethod
    def from_bundle(cls, bundle: ContentBundle) -> "LessonContent":
        relations = {
            r["id"]: RelationInfo(r["id"], r["word_a"], r["word_b"], r["relation_text"], r["reason_text"],
                                r.get("line_label_example") or "")
            for r in bundle.relations
        }
        no_reason = {q["id"] for q in bundle.questions if not q["reason_needed"]}
        by_question: dict[str, list[RelationInfo]] = {}
        for link in bundle.question_relations:
            relation = replace(relations[link["relation_id"]], reason_optional=link["question_id"] in no_reason)
            by_question.setdefault(link["question_id"], []).append(relation)
        for items in by_question.values():
            items.sort(key=lambda r: r.id)
        return cls(
            relations_by_question=by_question,
            word_terms={k["word"]: list(k.get("aliases") or []) for k in bundle.keywords},
            pairs=[(r.word_a, r.word_b) for r in relations.values()],
        )


def read_cases(path: str | Path) -> list[Case]:
    wb = load_workbook(path, read_only=True, data_only=True)
    if SHEET not in wb.sheetnames:
        raise ValueError(f"엑셀에 '{SHEET}' 탭이 없습니다.")
    rows = wb[SHEET].iter_rows(values_only=True)
    header = [str(h).strip() if h is not None else "" for h in next(rows, ())]
    missing = [c for c in ("사례ID", "문항ID", "기대 상태", "판서의 선", "아이의 설명") if c not in header]
    if missing:
        raise ValueError(f"[{SHEET}] 첫 줄에 이 칸이 없습니다: {', '.join(missing)}")
    cases = []
    for cells in rows:
        values = {
            field_name: str(cells[header.index(col)]).strip()
            if col in header and header.index(col) < len(cells) and cells[header.index(col)] is not None
            else ""
            for col, field_name in COLUMNS.items()
        }
        if values["id"] and values["question_id"]:
            cases.append(Case(**values))
    return cases


def parse_lines(text: str) -> dict:
    """'벼 -먹혀요-> 메뚜기, 메뚜기 -> 개구리'를 판서 JSON으로 바꿉니다."""
    text = re.sub(r"\s*\([^)]*\)\s*$", "", text or "").strip()
    board: dict = {"cards": [], "boxes": [], "lines": []}
    if not text or text.startswith("("):
        return board
    card_ids: dict[str, str] = {}

    def card(name: str) -> str:
        if name not in card_ids:
            card_ids[name] = f"card-{len(card_ids) + 1}"
            board["cards"].append({"id": card_ids[name], "text": name, "memo": None, "x": 0, "y": 0})
        return card_ids[name]

    for i, part in enumerate(p for p in text.split(",") if p.strip()):
        match = _LINE.match(part)
        if not match:
            raise ValueError(f"판서의 선을 읽을 수 없습니다: '{part.strip()}' (예: 벼 -먹혀요-> 메뚜기)")
        a, label, b = match.groups()
        board["lines"].append(
            {"id": f"line-{i + 1}", "from": card(a), "to": card(b), "label": (label or "").strip() or None}
        )
    return board


def _split_explanation(case: Case) -> tuple[str, str]:
    """(앞 괄호 설명, 실제 설명)"""
    match = _PREFIX.match(case.explanation or "")
    return (match.group(1), match.group(2).strip()) if match else ("", (case.explanation or "").strip())


def _explanations(case: Case, by_id: dict[str, Case], seen: frozenset[str] = frozenset()) -> list[str]:
    """이 사례 전에 한 설명들 + 이 사례의 설명 (오래된 것부터)"""
    if case.id in seen:
        raise ValueError(f"{case.id}: 설명이 서로를 가리킵니다.")
    prefix, body = _split_explanation(case)
    earlier: list[str] = []
    ref = re.search(r"(V\d+)의 설명 뒤", prefix)
    if ref:
        if ref.group(1) not in by_id:
            raise ValueError(f"{case.id}: 앞 설명으로 적힌 {ref.group(1)} 사례가 없습니다.")
        earlier = _explanations(by_id[ref.group(1)], by_id, seen | {case.id})
    return earlier + ([body] if body else [])


def is_forgotten_case(case: Case) -> bool:
    return case.method.startswith("잊은 문항") or "잊은 문항" in _split_explanation(case)[0]


def case_statements(case: Case, by_id: dict[str, Case]) -> list[Statement]:
    texts = _explanations(case, by_id)
    if is_forgotten_case(case):
        return [explanation_statement(1, texts[-1], _T0)] if texts else []
    statements = board_statements([(parse_lines(case.lines), _T0)])
    statements += [
        explanation_statement(i, text, _T0 + timedelta(minutes=i)) for i, text in enumerate(texts, start=1)
    ]
    return in_order(statements)


async def run_cases(cases: list[Case], content: LessonContent, finder: Finder | None = None) -> list[CaseResult]:
    finder = finder or content.finder()
    by_id = {c.id: c for c in cases}
    results = []
    for case in cases:
        expected = STATE_NAMES.get(case.expected.strip())
        if expected is None:
            results.append(CaseResult(case, None, None, note=f"기대 상태 '{case.expected}'는 판정 대상이 아님"))
            continue
        relations = content.relations_by_question.get(case.question_id)
        if not relations:
            results.append(CaseResult(case, expected, None, note=f"문항 {case.question_id}의 필요한 관계가 없음"))
            continue
        try:
            statements = case_statements(case, by_id)
        except ValueError as exc:
            results.append(CaseResult(case, expected, None, note=str(exc)))
            continue
        request = {
            "question": {"id": case.question_id, "prompt": ""},
            "relations": [r.as_finder_input() for r in relations],
            "statements": [{"id": s.id, "source": s.source, "text": s.text} for s in statements],
        }
        evaluation = evaluate(await finder(request), relations, statements, content.keyword_terms)
        results.append(CaseResult(case, expected, evaluation.state, evaluation))
    return results
