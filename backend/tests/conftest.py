"""API 테스트 준비물.

테스트는 .env의 DATABASE_URL(dev 브랜치)에 연결하지만, 테스트 하나가 끝날 때마다
그동안 한 일을 모두 되돌립니다(rollback). 그래서 dev DB의 데이터는 바뀌지 않습니다.
DB에 연결할 수 없으면 API 테스트는 건너뜁니다.
"""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db import get_db, get_engine
from app.main import app
from app.models import Lesson
from app.quiz.llms import get_llms, keyword_llms


@pytest.fixture
def db() -> Iterator[Session]:
    try:
        connection = get_engine().connect()
    except Exception as exc:  # .env가 없거나 DB에 닿지 않을 때
        pytest.skip(f"DB에 연결할 수 없어 건너뜁니다: {exc.__class__.__name__}")
    outer = connection.begin()
    # API 안의 commit()은 진짜 저장이 아니라 savepoint까지만 갑니다.
    session = Session(
        bind=connection,
        join_transaction_mode="create_savepoint",
        autoflush=False,
        expire_on_commit=False,
    )
    try:
        yield session
    finally:
        session.close()
        outer.rollback()
        connection.close()


@pytest.fixture
def client(db: Session) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: db
    # .env에 키가 있어도 테스트는 진짜 LLM을 부르지 않습니다 (돈이 들고 결과가 매번 다름)
    app.dependency_overrides[get_llms] = keyword_llms
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


@pytest.fixture
def lesson(db: Session) -> Lesson:
    """테스트 전용 차시. 테스트가 끝나면 사라집니다."""
    item = Lesson(
        id="TEST_C1",
        unit_name="테스트 단원",
        lesson_no=99,
        title="팀용 제목",
        today_question="벼가 만든 양분은 어디로 갈까?",
        recall_questions=["먹이 사슬이 뭐였지?", "생산자는 누구였지?"],
    )
    db.add(item)
    db.flush()
    return item
