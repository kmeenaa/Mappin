"""콘텐츠 테이블: 기획팀 시트 1~6을 그대로 옮겨 담습니다. 서비스 중에는 읽기만 합니다.

ID는 시트의 ID(C1, R1, Q1, M1)를 그대로 씁니다. docs/ERD.md 참고.
"""

from sqlalchemy import (
    BigInteger,
    Boolean,
    ForeignKey,
    Identity,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models.enums import QuestionPurpose, QuestionType, Speaker, enum_type

SHEET_ID = String(20)


class Lesson(Base):
    """시트 1 차시"""

    __tablename__ = "lesson"

    id: Mapped[str] = mapped_column(SHEET_ID, primary_key=True)  # C1
    unit_name: Mapped[str] = mapped_column(Text)  # 단원명
    lesson_no: Mapped[int] = mapped_column(Integer)  # 차시 번호
    title: Mapped[str] = mapped_column(Text)  # 차시 제목 (팀용)
    today_question: Mapped[str] = mapped_column(Text)  # 오늘의 질문
    recall_questions: Mapped[list[str]] = mapped_column(
        ARRAY(Text), server_default=text("'{}'")
    )  # 떠올리기 질문 1~3
    standard_code: Mapped[str | None] = mapped_column(Text)  # 성취기준 코드
    source_ref: Mapped[str | None] = mapped_column(Text)  # 참고한 자료와 쪽
    author: Mapped[str | None] = mapped_column(Text)  # 작성자
    memo: Mapped[str | None] = mapped_column(Text)


class Keyword(Base):
    """시트 2 핵심 단어"""

    __tablename__ = "keyword"
    __table_args__ = (UniqueConstraint("lesson_id", "word"),)

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    lesson_id: Mapped[str] = mapped_column(ForeignKey("lesson.id", ondelete="CASCADE"), index=True)
    word: Mapped[str] = mapped_column(Text)  # 핵심 단어 (표준)
    aliases: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default=text("'{}'"))  # 다른 표현
    sound_alikes: Mapped[list[str]] = mapped_column(
        ARRAY(Text), server_default=text("'{}'")
    )  # 잘못 들릴 수 있는 말 (STT 보정)
    confusables: Mapped[list[str]] = mapped_column(
        ARRAY(Text), server_default=text("'{}'")
    )  # 헷갈리는 말 (되묻기용). 아이가 이 말을 쓰면 안내자가 되물을 수 있음
    memo: Mapped[str | None] = mapped_column(Text)


class Relation(Base):
    """시트 3 정답 관계"""

    __tablename__ = "relation"

    id: Mapped[str] = mapped_column(SHEET_ID, primary_key=True)  # R1
    lesson_id: Mapped[str] = mapped_column(ForeignKey("lesson.id", ondelete="CASCADE"), index=True)
    word_a: Mapped[str] = mapped_column(Text)  # 단어 A
    word_b: Mapped[str] = mapped_column(Text)  # 단어 B
    relation_text: Mapped[str] = mapped_column(Text)  # 관계
    reason_text: Mapped[str] = mapped_column(Text)  # 이유
    line_label_example: Mapped[str | None] = mapped_column(Text)  # 선 위의 말 예시


class Question(Base):
    """시트 4 문항"""

    __tablename__ = "question"

    id: Mapped[str] = mapped_column(SHEET_ID, primary_key=True)  # Q1
    lesson_id: Mapped[str] = mapped_column(ForeignKey("lesson.id", ondelete="CASCADE"), index=True)
    prompt: Mapped[str] = mapped_column(Text)  # 지문
    answer: Mapped[str] = mapped_column(Text)  # 정답
    answer_reason: Mapped[str] = mapped_column(Text)  # 정답 이유
    qtype: Mapped[QuestionType] = mapped_column(enum_type(QuestionType, "question_type"))
    # 용도: 쪽지시험 / 기본 문제. 시트에 칸이 없거나 비어 있으면 쪽지시험
    purpose: Mapped[QuestionPurpose] = mapped_column(
        enum_type(QuestionPurpose, "question_purpose"), server_default=QuestionPurpose.QUIZ.value
    )
    choices: Mapped[dict | None] = mapped_column(JSONB)  # {"1": "...", "2": "..."} 객관식만
    hint_template: Mapped[str | None] = mapped_column(Text)  # 힌트 문장 ({단어} 포함 가능)
    hint_keyword: Mapped[str | None] = mapped_column(Text)  # 힌트가 짚을 단어 (표준 단어)
    # 힌트 2단계: 개념을 다시 설명해 주는 글. 1단계(hint_template, 판서 다시 보기)를 본 뒤에 열립니다.
    concept_explanation: Mapped[str | None] = mapped_column(Text)
    # 이유까지 말해야 맞음인지. False면 관계만 말해도 맞음 (시트에 칸이 없거나 비어 있으면 True)
    reason_needed: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))


class QuestionRelation(Base):
    """문항의 '필요한 관계' (문항 ↔ 관계, 여러 개 대 여러 개)"""

    __tablename__ = "question_relation"

    question_id: Mapped[str] = mapped_column(
        ForeignKey("question.id", ondelete="CASCADE"), primary_key=True
    )
    relation_id: Mapped[str] = mapped_column(
        ForeignKey("relation.id", ondelete="CASCADE"), primary_key=True
    )


class Misconception(Base):
    """시트 5 흔한 오개념"""

    __tablename__ = "misconception"

    id: Mapped[str] = mapped_column(SHEET_ID, primary_key=True)  # M1
    question_id: Mapped[str] = mapped_column(
        ForeignKey("question.id", ondelete="CASCADE"), index=True
    )
    belief: Mapped[str] = mapped_column(Text)  # 아이들이 자주 하는 틀린 생각
    wrong_answer: Mapped[str] = mapped_column(Text)  # AI 학생의 틀린 답
    wrong_reason: Mapped[str] = mapped_column(Text)  # AI 학생이 말할 틀린 이유
    memo: Mapped[str | None] = mapped_column(Text)


class FixedLine(Base):
    """시트 6 고정 문장 (차시와 관계없이 공통)"""

    __tablename__ = "fixed_line"
    __table_args__ = (UniqueConstraint("situation", "step"),)

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    speaker: Mapped[Speaker] = mapped_column(enum_type(Speaker, "speaker"))
    situation: Mapped[str] = mapped_column(Text)  # 상황
    step: Mapped[str] = mapped_column(Text)  # 1단계~3단계, 또는 "-"
    text: Mapped[str] = mapped_column(Text)  # 문장 ({카드} 등 자리 포함)
    slot_desc: Mapped[str | None] = mapped_column(Text)  # 끼워 넣는 값
    prd_ref: Mapped[str | None] = mapped_column(Text)  # PRD 절
