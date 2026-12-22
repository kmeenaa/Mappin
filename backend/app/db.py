"""DB 연결(engine)과 세션, 모든 테이블 모델의 부모 클래스(Base)."""

from collections.abc import Iterator

from sqlalchemy import MetaData, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings

# 제약 조건 이름을 일정한 규칙으로 붙입니다. Alembic이 나중에 바꾸거나 지울 때 이름으로 찾기 때문입니다.
NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


# pool_pre_ping: Neon DB가 잠들었다 깨어나도 끊긴 연결을 다시 잡습니다.
engine = create_engine(get_settings().sqlalchemy_url, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    """API 함수에서 Depends(get_db)로 받아 쓰는 DB 세션. 요청이 끝나면 닫힙니다."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
