"""판정 실행: DB에서 재료를 모으고(prepare) → 찾는 LLM과 규칙으로 판정하고(run) → 저장합니다(save).

쪽지시험을 시작할 때 문항 10~15개를 한꺼번에 판정해야 해서 세 단계를 나눴습니다.
prepare와 save는 DB를 쓰고, run은 DB 없이 LLM만 부르므로 여러 문항의 run을 동시에 돌릴 수 있습니다.
"""

import asyncio
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.judging.finder import Finder, FinderCall, KeywordFinder, call_finder
from app.judging.rules import Evaluation, RelationInfo, evaluate, strictest
from app.judging.statements import (
    Statement,
    board_statements,
    explanation_statement,
    in_order,
)
from app.models import (
    BoardSnapshot,
    Explanation,
    Judgement,
    Keyword,
    LlmCall,
    Question,
    QuestionRelation,
    Quiz,
    Relation,
    TeachingSession,
)
from app.models.enums import JudgementTrigger, LlmRole


class FinderUnavailable(Exception):
    """찾는 LLM이 다시 시도해도 답하지 않았습니다. 호출 기록은 저장되어 있습니다."""

    def __init__(self, call: FinderCall, llm_call_id: int | None):
        super().__init__(call.error)
        self.call = call
        self.llm_call_id = llm_call_id


@dataclass
class Prepared:
    question_id: str
    relations: list[RelationInfo]
    statements: list[Statement]
    keyword_terms: set[str]
    board_snapshot_id: int | None
    request: dict  # 찾는 LLM에 보낼 입력


FINDER_CALLS = 2  # 같은 입력으로 찾는 LLM을 동시에 부르는 횟수. 가장 엄격한 판정을 씁니다 (rules.strictest)


@dataclass
class Judged:
    prepared: Prepared
    calls: list[FinderCall]  # 동시에 부른 호출 모두
    evaluations: list[Evaluation | None]  # 호출마다의 판정. 실패한 호출은 None
    chosen: int | None  # 쓴 호출의 번호. 모두 실패하면 None

    @property
    def call(self) -> FinderCall:
        """쓴 호출. 모두 실패했으면 마지막 호출."""
        return self.calls[self.chosen if self.chosen is not None else -1]

    @property
    def evaluation(self) -> Evaluation | None:
        return None if self.chosen is None else self.evaluations[self.chosen]


def keyword_terms(db: Session, lesson_id: str) -> dict[str, list[str]]:
    """핵심 단어 → [다른 표현들]"""
    return {
        k.word: list(k.aliases or [])
        for k in db.scalars(select(Keyword).where(Keyword.lesson_id == lesson_id))
    }


def default_finder(db: Session, lesson_id: str) -> Finder:
    """LLM 없이 쓰는 가짜 찾는 LLM(단어 맞추기). 진짜 LLM은 app/quiz/llms.py에서 고릅니다."""
    pairs = db.execute(
        select(Relation.word_a, Relation.word_b).where(Relation.lesson_id == lesson_id)
    ).all()
    return KeywordFinder(keyword_terms(db, lesson_id), [tuple(p) for p in pairs])


def prepare(
    db: Session,
    *,
    session_id: int,
    question_id: str,
    only_explanation_ids: list[int] | None = None,
) -> Prepared:
    """판정 재료를 모읍니다.

    보통은 마지막 판서 + 이 수업의 모든 설명을 봅니다.
    잊은 문항을 다시 설명한 경우에는 그 설명만 봅니다 (PRD 4-2): only_explanation_ids.
    """
    session = db.get(TeachingSession, session_id)
    question = db.get(Question, question_id)
    if session is None or question is None:
        raise LookupError("수업이나 문항을 찾을 수 없습니다.")
    if question.lesson_id != session.lesson_id:
        raise ValueError(f"문항 {question_id}은 이 수업의 차시 문항이 아닙니다.")

    relations = [
        RelationInfo(r.id, r.word_a, r.word_b, r.relation_text, r.reason_text, r.line_label_example or "",
                     reason_optional=not question.reason_needed)
        for r in db.scalars(
            select(Relation)
            .join(QuestionRelation, QuestionRelation.relation_id == Relation.id)
            .where(QuestionRelation.question_id == question_id)
            .order_by(Relation.id)
        )
    ]

    statements: list[Statement] = []
    board_snapshot_id = None
    explanation_query = select(Explanation).where(Explanation.session_id == session_id)
    if only_explanation_ids is None:
        snapshots = db.scalars(
            select(BoardSnapshot)
            .where(BoardSnapshot.session_id == session_id)
            .order_by(BoardSnapshot.version)
        ).all()
        if snapshots:
            board_snapshot_id = snapshots[-1].id
            statements += board_statements((s.data, s.created_at) for s in snapshots)
    else:
        explanation_query = explanation_query.where(Explanation.id.in_(only_explanation_ids))
    for e in db.scalars(explanation_query.order_by(Explanation.created_at, Explanation.id)):
        statements.append(explanation_statement(e.id, e.final_text, e.created_at))
    statements = in_order(statements)

    terms = keyword_terms(db, session.lesson_id)
    return Prepared(
        question_id=question_id,
        relations=relations,
        statements=statements,
        keyword_terms={t for word, aliases in terms.items() for t in (word, *aliases)},
        board_snapshot_id=board_snapshot_id,
        request={
            "question": {"id": question.id, "prompt": question.prompt},
            "relations": [r.as_finder_input() for r in relations],
            "statements": [{"id": s.id, "source": s.source, "text": s.text} for s in statements],
        },
    )


async def run(
    prepared: Prepared, finder: Finder, *, timeout: float = 8.0, retries: int = 1, calls: int | None = None
) -> Judged:
    """찾는 LLM을 calls번 동시에 부르고, 규칙으로 정한 상태 중 가장 엄격한 것을 씁니다. DB는 쓰지 않습니다.

    한 호출이 실패하면 성공한 호출의 판정을 씁니다. 가짜 찾는 LLM(단어 맞추기)은 늘 같은 답이라 한 번만 부릅니다.
    """
    if calls is None:
        calls = 1 if isinstance(finder, KeywordFinder) else FINDER_CALLS
    results = list(
        await asyncio.gather(
            *(call_finder(finder, prepared.request, timeout=timeout, retries=retries) for _ in range(calls))
        )
    )
    evaluations = [
        evaluate(c.response, prepared.relations, prepared.statements, prepared.keyword_terms)
        if c.response is not None
        else None
        for c in results
    ]
    return Judged(prepared, results, evaluations, strictest(evaluations))


def save(
    db: Session, judged: Judged, *, quiz_id: int, trigger: JudgementTrigger, finder: Finder
) -> Judgement:
    """LLM 호출 기록과 판정을 저장합니다(commit은 부르는 쪽에서). 찾는 LLM이 실패했으면 기록만 남기고 FinderUnavailable.

    동시에 부른 호출은 모두 llm_call에 남기고, 판정에 쓴 호출은 judgement.finder_call_id로 가리킵니다.
    """
    session_id = db.get(Quiz, quiz_id).session_id
    llm_calls = []
    for call in judged.calls:
        response = call.response or {}
        llm_call = LlmCall(
            session_id=session_id,
            role=LlmRole.FINDER,
            model=str(response.get("model") or getattr(finder, "model", "unknown")),
            prompt_version=str(response.get("prompt_version") or getattr(finder, "prompt_version", "unknown")),
            request=judged.prepared.request,
            response=call.response if call.response is not None else {"error": call.error},
            latency_ms=call.latency_ms,
            status=call.status,
            retry_count=call.retry_count,
        )
        db.add(llm_call)
        llm_calls.append(llm_call)
    db.flush()

    if judged.evaluation is None:
        raise FinderUnavailable(judged.call, llm_calls[-1].id)
    used = llm_calls[judged.chosen]

    judgement = Judgement(
        quiz_id=quiz_id,
        question_id=judged.prepared.question_id,
        board_snapshot_id=judged.prepared.board_snapshot_id,
        trigger=trigger,
        state=judged.evaluation.state,
        evidence=judged.evaluation.evidence(),
        quote_verified=judged.evaluation.quote_verified,
        finder_call_id=used.id,
    )
    db.add(judgement)
    db.flush()
    return judgement


async def judge_question(
    db: Session,
    *,
    quiz_id: int,
    session_id: int,
    question_id: str,
    trigger: JudgementTrigger,
    finder: Finder | None = None,
    only_explanation_ids: list[int] | None = None,
) -> Judgement:
    """문항 하나를 판정해 저장합니다. 세 단계를 한 번에 하는 편의 함수."""
    prepared = prepare(
        db, session_id=session_id, question_id=question_id, only_explanation_ids=only_explanation_ids
    )
    finder = finder or default_finder(db, db.get(TeachingSession, session_id).lesson_id)
    judged = await run(prepared, finder)
    return save(db, judged, quiz_id=quiz_id, trigger=trigger, finder=finder)
