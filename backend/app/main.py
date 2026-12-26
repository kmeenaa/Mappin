"""Mappin API 서버의 시작점. 실행: uvicorn app.main:app --reload (backend 폴더에서)"""

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api import account, children, dev, lessons, quizzes, sessions, students
from app.config import get_settings
from app.db import get_db

app = FastAPI(title="Mappin API", version="0.1.0")

app.include_router(account.router)
app.include_router(children.router)
app.include_router(children.connect_router)
app.include_router(students.router)
app.include_router(lessons.router)
app.include_router(sessions.router)
app.include_router(quizzes.quizzes)
app.include_router(quizzes.items)
if get_settings().enable_dev_tools:
    app.include_router(dev.router)

# 프론트엔드(다른 주소)에서 이 서버를 부를 수 있게 허용합니다.
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    """서버가 살아 있는지만 봅니다. Render가 서버 상태를 확인할 때도 씁니다."""
    return {"status": "ok"}


@app.get("/health/db")
def health_db(db: Session = Depends(get_db)) -> dict:
    """DB까지 연결되는지 봅니다."""
    db.execute(text("SELECT 1"))
    return {"status": "ok", "db": "connected"}
