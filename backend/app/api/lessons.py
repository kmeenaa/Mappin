"""차시 내용 보기, 음성 인식 결과 보정."""

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.common import get_lesson
from app.db import get_db
from app.models import Keyword
from app.schemas import LessonOut, SttChange, SttCorrectIn, SttCorrectOut
from app.stt import KeywordForms, correct

router = APIRouter(prefix="/lessons", tags=["차시"])


@router.get("/{lesson_id}", response_model=LessonOut)
def read_lesson(lesson_id: str, db: Session = Depends(get_db)) -> LessonOut:
    """오늘의 질문과 떠올리기 질문. 정답, 핵심 단어, 문항은 보내지 않습니다."""
    return LessonOut.model_validate(get_lesson(db, lesson_id))


@router.post("/{lesson_id}/stt-correct", response_model=SttCorrectOut)
def correct_speech(lesson_id: str, body: SttCorrectIn, db: Session = Depends(get_db)) -> SttCorrectOut:
    """음성 인식 결과에서 잘못 들린 핵심 단어를 고칩니다. 저장하지 않습니다.

    시트 2의 '잘못 들릴 수 있는 말'을 씁니다. 예) C4에서 "혀랙이 현관을 타고 가" → "혈액이 혈관을 타고 가".
    아이가 판서에 쓴 단어(words) 안에서만 바꿉니다. 판서에 '혈관'이 없으면 "현관"은 그대로 둡니다.
    고친 글을 아이에게 보여 주고, 아이가 확인한 글을 설명 저장 API에 보냅니다
    (raw_text = 들린 그대로, corrected_text = 이 API의 text, final_text = 아이가 확인한 글).
    """
    get_lesson(db, lesson_id)
    keywords = db.scalars(select(Keyword).where(Keyword.lesson_id == lesson_id)).all()
    forms = [KeywordForms(k.word, tuple(k.aliases or ()), tuple(k.sound_alikes or ())) for k in keywords]
    text, changes = correct(body.text, forms, body.words)
    return SttCorrectOut(
        text=text,
        changes=[SttChange(heard=c.heard, word=c.word, start=c.start, end=c.end) for c in changes],
    )
