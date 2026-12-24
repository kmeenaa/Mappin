"""차시 내용 보기, 음성 인식, 음성 인식 결과 보정."""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.common import get_lesson
from app.db import get_db
from app.models import Keyword
from app.schemas import LessonOut, SttChange, SttCorrectIn, SttCorrectOut, SttOut
from app.speech import SpeechTimeout, Transcriber, audio_extension, get_transcriber
from app.stt import KeywordForms, correct, written_keywords

MAX_AUDIO_BYTES = 10 * 1024 * 1024  # 10MB. 브라우저 녹음 1분은 보통 1MB 안쪽입니다.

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
    text, changes = correct(body.text, _keyword_forms(db, lesson_id), body.words)
    return SttCorrectOut(text=text, changes=_changes_out(changes))


@router.post("/{lesson_id}/stt", response_model=SttOut)
def speech_to_text(
    lesson_id: str,
    audio: Annotated[UploadFile, File(description="녹음 파일 (webm, mp4, m4a, ogg, wav, mp3 …), 10MB까지")],
    words: Annotated[
        list[str],
        Form(
            description="아이가 판서에 쓴 카드 글자와 상자 이름. 단어마다 words 칸을 하나씩 보내거나, "
            "쉼표로 이어 한 칸에 보냅니다 (예: 근육,뼈,아래팔뼈)."
        ),
    ] = [],
    db: Session = Depends(get_db),
    transcribe: Transcriber | None = Depends(get_transcriber),
) -> SttOut:
    """아이의 말을 글로 바꾸고, 잘못 들린 핵심 단어까지 고쳐서 돌려줍니다. 음성은 저장하지 않습니다.

    OpenAI 음성 인식에 아이가 판서에 쓴 핵심 단어를 힌트로 넣습니다. 받아 적은 글은 stt-correct와 같은 규칙으로
    고칩니다. 아이에게 text를 보여 주고 확인받은 뒤, 설명 저장 API에
    raw_text(들린 그대로), corrected_text(text), final_text(아이가 확인한 글)를 보냅니다.
    오류의 detail은 모두 아이에게 그대로 보여 줘도 되는 문장입니다.
    """
    get_lesson(db, lesson_id)
    ext = audio_extension(audio.filename, audio.content_type)
    if ext is None:
        raise HTTPException(415, "이 녹음 형식은 받을 수 없어요. 글로 써 줄래?")
    data = audio.file.read(MAX_AUDIO_BYTES + 1)
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "녹음이 너무 길어요. 조금씩 나눠서 말해 줄래?")
    if not data:
        raise HTTPException(422, "녹음이 비어 있어요. 다시 말해 줄래?")
    if transcribe is None:
        raise HTTPException(503, "지금은 말로 설명하기를 쓸 수 없어요. 글로 써 줄래?")

    forms = _keyword_forms(db, lesson_id)
    words = _split_words(words)
    hints = [k.word for k in forms if k.word in written_keywords(forms, words)]
    try:
        raw = transcribe(data, f"speech.{ext}", hints).strip()
    except SpeechTimeout:
        raise HTTPException(503, "말을 글로 바꾸는 데 오래 걸려요. 다시 해 보거나 글로 써 줄래?") from None
    except Exception:
        raise HTTPException(503, "말을 글로 바꾸지 못했어요. 다시 해 보거나 글로 써 줄래?") from None
    finally:
        del data
    if not raw:
        raise HTTPException(422, "잘 안 들렸어요. 다시 말해 줄래?")
    text, changes = correct(raw, forms, words)
    return SttOut(raw_text=raw, text=text, changes=_changes_out(changes))


def _split_words(words: list[str]) -> list[str]:
    """words 칸들을 단어 목록으로. Swagger 화면처럼 쉼표로 이어 보낸 칸은 나눕니다. 300개까지만 씁니다."""
    return [w.strip() for item in words for w in item.split(",") if w.strip()][:300]


def _keyword_forms(db: Session, lesson_id: str) -> list[KeywordForms]:
    keywords = db.scalars(select(Keyword).where(Keyword.lesson_id == lesson_id).order_by(Keyword.id)).all()
    return [KeywordForms(k.word, tuple(k.aliases or ()), tuple(k.sound_alikes or ())) for k in keywords]


def _changes_out(changes) -> list[SttChange]:
    return [SttChange(heard=c.heard, word=c.word, start=c.start, end=c.end) for c in changes]
