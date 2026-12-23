"""검사를 통과한 시트 내용을 DB에 넣습니다.

몇 번을 다시 돌려도 같은 결과가 되도록 만듭니다.
- 이미 있는 ID는 시트 내용으로 덮어쓰고(upsert), 없는 ID는 새로 넣습니다.
- 시트에 있는 차시에 대해서는, 시트에서 지워진 단어·관계·문항·오개념을 DB에서도 지웁니다.
  단, 이미 쪽지시험 기록이 있는 문항·오개념은 기록이 깨지지 않게 남겨 두고 알려 줍니다.
- 시트에 없는 차시는 건드리지 않습니다. 단, 시트에서 '작성 예시'로 표시한 차시는 DB에서 지웁니다.
- 전체가 한 번에 들어가거나(커밋), 중간에 오류가 나면 아무것도 들어가지 않습니다(롤백).
"""

from dataclasses import dataclass, field

from sqlalchemy import delete, literal_column, select, tuple_
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.content_import.validate import ContentBundle
from app.models import (
    FixedLine,
    Keyword,
    Lesson,
    Misconception,
    Question,
    QuestionRelation,
    Relation,
)


@dataclass
class TableResult:
    inserted: int = 0
    updated: int = 0
    deleted: int = 0
    kept: list[str] = field(default_factory=list)  # 기록이 있어 못 지운 ID


@dataclass
class WriteReport:
    tables: dict[str, TableResult] = field(default_factory=dict)


def _upsert(session: Session, model, rows: list[dict], conflict_cols: list[str]) -> TableResult:
    result = TableResult()
    if not rows:
        return result
    stmt = insert(model).values(rows)
    update_cols = {c: stmt.excluded[c] for c in rows[0] if c not in conflict_cols}
    if update_cols:
        stmt = stmt.on_conflict_do_update(index_elements=conflict_cols, set_=update_cols)
    else:
        stmt = stmt.on_conflict_do_nothing(index_elements=conflict_cols)
    # PostgreSQL에서 xmax = 0 이면 이번에 새로 들어간 줄, 아니면 덮어쓴 줄입니다.
    flags = session.execute(stmt.returning(literal_column("(xmax = 0)"))).scalars().all()
    result.inserted = sum(1 for f in flags if f)
    result.updated = sum(1 for f in flags if not f)
    return result


def _delete_each(session: Session, model, ids: list[str], result: TableResult) -> None:
    """쪽지시험 기록이 가리키고 있으면 지우지 않고 남깁니다(한 줄씩 저장점으로 시도)."""
    for obj_id in ids:
        try:
            with session.begin_nested():
                session.execute(delete(model).where(model.id == obj_id))
            result.deleted += 1
        except IntegrityError:
            result.kept.append(obj_id)


def write_bundle(session: Session, bundle: ContentBundle) -> WriteReport:
    report = WriteReport()
    t = report.tables
    lesson_ids = bundle.lesson_ids

    # 0) 시트에서 '작성 예시'로 표시한 차시는 DB에서도 지웁니다(단어·관계·문항·오개념까지).
    #    예시 차시의 관계ID·오개념ID를 진짜 차시가 다시 쓰기도 해서, 덮어쓰기 전에 먼저 지워야 합니다.
    #    수업이나 쪽지시험 기록이 있으면 지우지 않고 남겨 둡니다.
    removed = TableResult()
    _delete_each(session, Lesson, bundle.skipped_lessons, removed)

    # 1) 덮어쓰기/추가 (부모 테이블부터)
    t["lesson"] = _upsert(session, Lesson, bundle.lessons, ["id"])
    t["lesson"].deleted = removed.deleted
    t["lesson"].kept = removed.kept
    t["keyword"] = _upsert(session, Keyword, bundle.keywords, ["lesson_id", "word"])
    t["relation"] = _upsert(session, Relation, bundle.relations, ["id"])
    t["question"] = _upsert(session, Question, bundle.questions, ["id"])
    t["misconception"] = _upsert(session, Misconception, bundle.misconceptions, ["id"])
    t["fixed_line"] = _upsert(session, FixedLine, bundle.fixed_lines, ["situation", "step"])

    # 문항 ↔ 관계: 시트에 있는 문항은 연결을 시트 그대로 다시 만듭니다.
    question_ids = [q["id"] for q in bundle.questions]
    qr = TableResult()
    if question_ids:
        qr.deleted = session.execute(
            delete(QuestionRelation).where(QuestionRelation.question_id.in_(question_ids))
        ).rowcount
    if bundle.question_relations:
        session.execute(insert(QuestionRelation).values(bundle.question_relations))
        qr.inserted = len(bundle.question_relations)
    t["question_relation"] = qr

    # 2) 시트에서 지워진 것 정리 (시트에 있는 차시만)
    if lesson_ids:
        keep_words = [(k["lesson_id"], k["word"]) for k in bundle.keywords]
        stmt = delete(Keyword).where(Keyword.lesson_id.in_(lesson_ids))
        if keep_words:
            stmt = stmt.where(tuple_(Keyword.lesson_id, Keyword.word).not_in(keep_words))
        t["keyword"].deleted = session.execute(stmt).rowcount

        keep_relations = [r["id"] for r in bundle.relations]
        stmt = delete(Relation).where(Relation.lesson_id.in_(lesson_ids))
        if keep_relations:
            stmt = stmt.where(Relation.id.not_in(keep_relations))
        t["relation"].deleted = session.execute(stmt).rowcount

        keep_misconceptions = [m["id"] for m in bundle.misconceptions]
        stale = select(Misconception.id).join(Question).where(Question.lesson_id.in_(lesson_ids))
        if keep_misconceptions:
            stale = stale.where(Misconception.id.not_in(keep_misconceptions))
        _delete_each(session, Misconception, list(session.scalars(stale)), t["misconception"])

        stale = select(Question.id).where(Question.lesson_id.in_(lesson_ids))
        if question_ids:
            stale = stale.where(Question.id.not_in(question_ids))
        _delete_each(session, Question, list(session.scalars(stale)), t["question"])

    # 고정 문장은 차시와 관계없는 공통 문장이라 시트 6 전체가 기준입니다.
    # 시트 6이 통째로 비어 있으면 실수일 가능성이 커서 지우지 않습니다.
    if bundle.fixed_lines:
        keep_lines = [(f["situation"], f["step"]) for f in bundle.fixed_lines]
        t["fixed_line"].deleted = session.execute(
            delete(FixedLine).where(tuple_(FixedLine.situation, FixedLine.step).not_in(keep_lines))
        ).rowcount

    return report
