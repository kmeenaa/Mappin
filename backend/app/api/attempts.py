"""비밀번호와 코드를 계속 넣어 보는 것 막기. 서버가 다시 켜져도 이어지도록 DB에 적습니다."""

from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy import case, delete
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.clock import now_kst
from app.models import AttemptLimit

WINDOW = timedelta(minutes=10)


def take_try(db: Session, key: str, limit: int) -> None:
    """한 번 해 봤다고 적습니다. 10분 안에 limit번을 넘으면 429.

    맞는지 확인하기 전에 적어서, 여러 요청을 한꺼번에 보내도 limit번을 넘길 수 없습니다.
    """
    now = now_kst()
    old = AttemptLimit.started_at < now - WINDOW
    tries = db.scalar(
        insert(AttemptLimit)
        .values(key=key, tries=1, started_at=now)
        .on_conflict_do_update(
            index_elements=[AttemptLimit.key],
            set_={
                "tries": case((old, 1), else_=AttemptLimit.tries + 1),
                "started_at": case((old, now), else_=AttemptLimit.started_at),
            },
        )
        .returning(AttemptLimit.tries)
    )
    db.commit()
    if tries > limit:
        raise HTTPException(429, "여러 번 틀려서 잠깐 쉬어야 해요. 10분 뒤에 다시 해 주세요.")


def forget_tries(db: Session, key: str) -> None:
    """맞혔으면 처음부터 다시 셉니다. commit은 부르는 쪽에서 합니다."""
    db.execute(delete(AttemptLimit).where(AttemptLimit.key == key))
