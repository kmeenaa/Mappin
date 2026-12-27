"""상태 규칙: 확인을 통과한 인용만 보고 AI 학생의 상태를 정합니다 (PRD 4장).

관계 하나마다:
- 정답과 반대되는 말이 그 관계를 말한 것보다 나중이면(또는 관계를 말한 적이 없으면) → 틀림
- 관계를 말한 적이 없으면 → 빠짐
- 관계는 말했는데 이유가 없으면 → 이유 없음
  (시트 3의 이유가 "(이유 없어도 맞음)"인 관계, 시트 4의 '이유 필요'가 X인 문항은 이유를 묻지 않으므로 → 맞음)
- 관계와 이유가 모두 있으면 → 맞음

문항 하나는 필요한 관계들을 모아서:
- 하나라도 틀림 → 틀림 / 하나라도 빠짐 → 모름 / 하나라도 이유 없음 → 헷갈림 / 모두 맞음 → 맞음

단어만 늘어놓은 말("벼, 메뚜기, 개구리")은 관계로 치지 않습니다 (PRD 4-4).
"""

import re
from dataclasses import dataclass, field
from enum import StrEnum

from app.judging.quotes import Quote, locate, normalize
from app.judging.statements import Statement
from app.models.enums import JudgementState


REASON_FREE_MARK = "(이유없어도맞음)"  # 띄어쓰기를 지우고 비교


@dataclass(frozen=True)
class RelationInfo:
    """시트 3 정답 관계 하나"""

    id: str
    word_a: str
    word_b: str
    relation: str
    reason: str
    examples: str = ""  # 시트 3 '선 위의 말 예시' (예: "움직여요, 당겨요"). 짧은 이름 관계의 뜻을 알려 줌
    reason_optional: bool = False  # 시트 4 '이유 필요'가 X인 문항. 이유를 찾기는 하지만 없어도 맞음

    @property
    def reason_needed(self) -> bool:
        """시트 3의 이유 칸이 "(이유 없어도 맞음)"이거나 이유를 묻지 않는 문항이면 관계만 말해도 맞음입니다."""
        return not self.reason_optional and not re.sub(r"\s+", "", self.reason).startswith(REASON_FREE_MARK)

    def as_finder_input(self) -> dict:
        item = {
            "id": self.id,
            "word_a": self.word_a,
            "word_b": self.word_b,
            "relation": self.relation,
            "reason": self.reason,
        }
        examples = label_examples(self.examples)
        if examples:
            item["examples"] = examples
        return item


def label_examples(text: str | None) -> str:
    """'선 위의 말 예시' 중 찾는 LLM에 줄 말만 남깁니다. "(상자에 넣어도 됨)"처럼 괄호로 된 안내는 뺍니다."""
    text = (text or "").strip()
    return "" if not text or text.startswith("(") else text


class RelationStatus(StrEnum):
    CORRECT = "correct"  # 관계 + 이유
    NO_REASON = "no_reason"  # 관계만
    MISSING = "missing"  # 관계를 말하지 않음
    WRONG = "wrong"  # 반대되는 말이 가장 나중


@dataclass
class RelationResult:
    relation_id: str
    status: RelationStatus
    relation_quote: Quote | None = None
    reason_quote: Quote | None = None
    wrong_quote: Quote | None = None
    rejected: list[str] = field(default_factory=list)  # 확인에 실패해 버린 인용 종류


@dataclass
class Evaluation:
    state: JudgementState
    relations: list[RelationResult]
    quote_verified: bool  # LLM이 낸 인용이 모두 아이의 말에 있었는지

    def evidence(self) -> list[dict]:
        """DB의 judgement.evidence에 저장하고, 채점 뒤 근거로 보여 줄 내용."""
        items = []
        for result in self.relations:
            for kind in ("relation", "reason", "wrong"):
                quote = getattr(result, f"{kind}_quote")
                if quote is not None:
                    items.append({"relation_id": result.relation_id, "kind": kind, **quote.as_evidence()})
        return items


_STRICT_ORDER = (JudgementState.WRONG, JudgementState.UNKNOWN, JudgementState.CONFUSED, JudgementState.CORRECT)


def strictest(evaluations: list[Evaluation | None]) -> int | None:
    """같은 입력으로 여러 번 부른 판정 중 가장 엄격한 것(틀림 > 모름 > 헷갈림 > 맞음)의 번호.

    찾는 LLM이 가끔 틀린 말을 '관계를 말한 곳'으로 잘못 옮겨도, 다른 호출이 제대로 읽으면 엄격한 쪽을 씁니다.
    엄격한 쪽만 고르므로 틀림·모름이 맞음으로 바뀌는 일은 생기지 않습니다.
    같은 상태면 앞의 것, 모두 실패(None)면 None.
    """
    best: int | None = None
    for i, e in enumerate(evaluations):
        if e is None:
            continue
        if best is None or _STRICT_ORDER.index(e.state) < _STRICT_ORDER.index(evaluations[best].state):
            best = i
    return best


_TOKEN_SPLIT = re.compile(r"[\s,.!?·/]+")


def is_word_list(text: str, keyword_terms: set[str]) -> bool:
    """핵심 단어만 나란히 늘어놓은 말인지."""
    tokens = [t for t in _TOKEN_SPLIT.split(text) if t]
    return bool(tokens) and all(t in keyword_terms for t in tokens)


def _overlaps(a: Quote, b: Quote) -> bool:
    """두 인용이 같은 문장 안에서 겹치는지 (pos의 위치는 normalize한 글자 기준)."""
    if a.pos[0] != b.pos[0]:
        return False
    a_start, b_start = a.pos[1], b.pos[1]
    return a_start < b_start + len(normalize(b.text)) and b_start < a_start + len(normalize(a.text))


def relation_status(
    relation_quote: Quote | None,
    reason_quote: Quote | None,
    wrong_quote: Quote | None,
    *,
    reason_needed: bool = True,
) -> RelationStatus:
    # 틀린 말이 맞는 말보다 나중이면 틀림 (아이가 고쳐 말한 것을 반영).
    # 찾는 LLM이 같은 말(또는 겹치는 말)을 맞는 말과 틀린 말 양쪽에 적으면 어느 쪽이 나중인지 알 수 없으므로
    # 틀림으로 봅니다. 애매할 때 AI 학생이 정답을 말하지 않는 쪽이 '가르친 만큼만 안다'(PRD)에 맞습니다.
    if wrong_quote is not None and (
        relation_quote is None or wrong_quote.pos > relation_quote.pos or _overlaps(wrong_quote, relation_quote)
    ):
        return RelationStatus.WRONG
    if relation_quote is None:
        return RelationStatus.MISSING
    if reason_quote is None and reason_needed:
        return RelationStatus.NO_REASON
    return RelationStatus.CORRECT


def question_state(statuses: list[RelationStatus]) -> JudgementState:
    if not statuses:
        raise ValueError("문항에 필요한 관계가 없습니다. 시트 4의 '필요한 관계'를 확인하세요.")
    if RelationStatus.WRONG in statuses:
        return JudgementState.WRONG
    if RelationStatus.MISSING in statuses:
        return JudgementState.UNKNOWN
    if RelationStatus.NO_REASON in statuses:
        return JudgementState.CONFUSED
    return JudgementState.CORRECT


def evaluate(
    finder_output: dict,
    relations: list[RelationInfo],
    statements: list[Statement],
    keyword_terms: set[str],
) -> Evaluation:
    """찾는 LLM의 출력 → 인용 검사 → 상태. 출력이 이상해도 멈추지 않고, 없는 인용으로 칩니다."""
    raw = finder_output.get("relations") if isinstance(finder_output, dict) else None
    by_id = {
        item.get("relation_id"): item
        for item in (raw if isinstance(raw, list) else [])
        if isinstance(item, dict)
    }

    all_verified = True
    results = []
    for relation in relations:
        item = by_id.get(relation.id, {})
        quotes: dict[str, Quote | None] = {}
        rejected = []
        for kind in ("relation", "reason", "wrong"):
            given = item.get(f"{kind}_quote")
            quote = locate(given, statements) if given is not None else None
            if given is not None and quote is None:
                rejected.append(kind)
            quotes[kind] = quote
        if quotes["relation"] is not None and is_word_list(quotes["relation"].text, keyword_terms):
            quotes["relation"] = None
            rejected.append("relation:word_list")
        if any(not r.startswith("relation:") for r in rejected):
            all_verified = False
        results.append(
            RelationResult(
                relation_id=relation.id,
                status=relation_status(
                    quotes["relation"], quotes["reason"], quotes["wrong"], reason_needed=relation.reason_needed
                ),
                relation_quote=quotes["relation"],
                reason_quote=quotes["reason"],
                wrong_quote=quotes["wrong"],
                rejected=rejected,
            )
        )

    return Evaluation(
        state=question_state([r.status for r in results]),
        relations=results,
        quote_verified=all_verified,
    )
