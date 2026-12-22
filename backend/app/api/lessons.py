"""차시 내용 보기."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.common import get_lesson
from app.db import get_db
from app.schemas import LessonOut

router = APIRouter(prefix="/lessons", tags=["차시"])


@router.get("/{lesson_id}", response_model=LessonOut)
def read_lesson(lesson_id: str, db: Session = Depends(get_db)) -> LessonOut:
    """오늘의 질문과 떠올리기 질문. 정답, 핵심 단어, 문항은 보내지 않습니다."""
    return LessonOut.model_validate(get_lesson(db, lesson_id))
