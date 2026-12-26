"""계정 테이블: 보호자, 동의 기록, 로그인, 기기 연결 코드. docs/ERD.md 참고.

아이의 실명, 생년월일, 학교는 저장하지 않습니다. 비밀번호와 토큰은 원본이 아니라 해시만 저장합니다.
"""

from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, Identity, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models.enums import ConsentItem, enum_type


def _id() -> Mapped[int]:
    return mapped_column(BigInteger, Identity(), primary_key=True)


def _created_at() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now())


class Guardian(Base):
    """보호자 계정. 지우면 아이, 수업, 동의 기록, 로그인이 모두 함께 지워집니다."""

    __tablename__ = "guardian"

    id: Mapped[int] = _id()
    name: Mapped[str] = mapped_column(Text)
    email: Mapped[str] = mapped_column(Text, unique=True)  # 소문자로 바꿔 저장
    password_hash: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = _created_at()


class Consent(Base):
    """동의 기록. 바꿀 때마다 한 줄씩 쌓고, 항목마다 마지막 줄이 지금 상태입니다."""

    __tablename__ = "consent"

    id: Mapped[int] = _id()
    guardian_id: Mapped[int] = mapped_column(ForeignKey("guardian.id", ondelete="CASCADE"), index=True)
    item: Mapped[ConsentItem] = mapped_column(enum_type(ConsentItem, "consent_item"))
    agreed: Mapped[bool] = mapped_column(Boolean)
    version: Mapped[str] = mapped_column(Text)  # 보여 준 문서의 버전
    created_at: Mapped[datetime] = _created_at()


class LoginSession(Base):
    """로그인한 기기 하나. 토큰은 해시만 저장하므로 DB를 봐도 로그인할 수 없습니다."""

    __tablename__ = "login_session"

    id: Mapped[int] = _id()
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    guardian_id: Mapped[int] = mapped_column(ForeignKey("guardian.id", ondelete="CASCADE"), index=True)
    # 연결 코드로 들어온 아이 기기면 그 아이. 비어 있으면 보호자가 로그인한 기기
    student_id: Mapped[int | None] = mapped_column(ForeignKey("student.id", ondelete="CASCADE"), index=True)
    # 아이 기기에서 보호자 비밀번호를 확인하면 이 시각까지만 보호자 기능을 쓸 수 있음
    guardian_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _created_at()


class ConnectCode(Base):
    """아이 기기를 연결하는 6자리 코드. 아이마다 하나뿐이고, 쓰면 지웁니다."""

    __tablename__ = "connect_code"

    student_id: Mapped[int] = mapped_column(ForeignKey("student.id", ondelete="CASCADE"), primary_key=True)
    code: Mapped[str] = mapped_column(String(6), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class AttemptLimit(Base):
    """비밀번호와 코드를 계속 넣어 보는 것을 막는 기록. 이메일은 해시로만 적습니다."""

    __tablename__ = "attempt_limit"

    key: Mapped[str] = mapped_column(Text, primary_key=True)
    tries: Mapped[int] = mapped_column(Integer)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
