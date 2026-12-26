"""아이 프로필: 만들기, 고치기, 아이 비밀번호, 기기 연결 코드, 자료 삭제.

child_id는 다른 API의 student_id와 같은 번호입니다. AI 학생은 pet이라고 부릅니다.
"""

import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.account import consents_of, current_login, guardian_login, is_guardian, open_login, own_child
from app.api.attempts import forget_tries, take_try
from app.child_rules import is_allowed_name, is_weak_pin
from app.clock import now_kst
from app.db import get_db
from app.models import ConnectCode, LoginSession, Student, TeachingSession
from app.models.enums import ConsentItem
from app.schemas import (
    CheckResult,
    ChildCreate,
    ChildOut,
    ChildUpdate,
    ConnectCodeOut,
    ConnectIn,
    ConnectOut,
    Pet,
    PetName,
    PinIn,
)
from app.security import hash_secret, verify_secret

router = APIRouter(prefix="/children", tags=["아이 프로필"])
connect_router = APIRouter(tags=["아이 프로필"])

CODE_MINUTES = 10
PIN_TRIES = 10
# 코드는 누가 넣는지 모르므로 모두 합쳐서 셉니다. 100만 개 중 10분에 100개만 넣어 볼 수 있습니다.
CONNECT_TRIES = 100


def children_out(db: Session, children: list[Student]) -> list[ChildOut]:
    """한 보호자의 아이들. 음성과 친구 허용은 보호자의 지금 동의를 따릅니다."""
    if not children:
        return []
    consents = consents_of(db, children[0].guardian_id)
    return [
        ChildOut(
            id=child.id,
            nickname=child.nickname,
            grade=child.grade,
            teacher=child.teacher,
            pet=Pet(animal=child.pet_animal, name=child.pet_name) if child.pet_animal else None,
            has_pin=child.pin_hash is not None,
            welcomed_at=child.welcomed_at,
            practice_done_at=child.practice_done_at,
            voice_allowed=consents[ConsentItem.VOICE].agreed,
            friends_allowed=consents[ConsentItem.FRIENDS_VISIBILITY].agreed,
        )
        for child in children
    ]


def _saved(db: Session, child: Student) -> ChildOut:
    db.commit()
    return children_out(db, [child])[0]


def _check_name(name: str) -> None:
    if not is_allowed_name(name):
        raise HTTPException(400, "이름을 다시 지어 주세요.")


@router.get("", response_model=list[ChildOut])
def read_children(login: LoginSession = Depends(current_login), db: Session = Depends(get_db)) -> list[ChildOut]:
    """이 보호자의 아이들. 연결 코드로 들어온 아이 기기에서는 그 아이만 나옵니다."""
    query = select(Student).where(Student.guardian_id == login.guardian_id).order_by(Student.id)
    if not is_guardian(login):
        query = query.where(Student.id == login.student_id)
    return children_out(db, list(db.scalars(query)))


@router.post("", status_code=201, response_model=ChildOut)
def create_child(
    body: ChildCreate, login: LoginSession = Depends(guardian_login), db: Session = Depends(get_db)
) -> ChildOut:
    child = Student(
        guardian_id=login.guardian_id, nickname=body.nickname, grade=body.grade, teacher=body.teacher, day_offset=0
    )
    db.add(child)
    return _saved(db, child)


@router.patch("/{child_id}", response_model=ChildOut)
def update_child(body: ChildUpdate, child: Student = Depends(own_child), db: Session = Depends(get_db)) -> ChildOut:
    child.nickname = body.nickname
    return _saved(db, child)


@router.post("/{child_id}/welcome", response_model=ChildOut)
def mark_welcomed(child: Student = Depends(own_child), db: Session = Depends(get_db)) -> ChildOut:
    """첫 안내(A8)를 본 시각을 남깁니다."""
    child.welcomed_at = child.welcomed_at or now_kst()
    return _saved(db, child)


@router.post("/{child_id}/practice", response_model=ChildOut)
def mark_practice_done(child: Student = Depends(own_child), db: Session = Depends(get_db)) -> ChildOut:
    """튜토리얼을 마치거나 건너뛴 시각을 남깁니다."""
    child.practice_done_at = child.practice_done_at or now_kst()
    return _saved(db, child)


@router.post("/{child_id}/pet", response_model=ChildOut)
def choose_pet(body: Pet, child: Student = Depends(own_child), db: Session = Depends(get_db)) -> ChildOut:
    """가르칠 AI 학생 고르기(A10). 동물은 한 번 고르면 바꿀 수 없습니다."""
    if child.pet_animal is not None:
        raise HTTPException(409, "이미 학생을 골랐어요.")
    _check_name(body.name)
    child.pet_animal, child.pet_name = body.animal, body.name
    return _saved(db, child)


@router.patch("/{child_id}/pet", response_model=ChildOut)
def rename_pet(body: PetName, child: Student = Depends(own_child), db: Session = Depends(get_db)) -> ChildOut:
    if child.pet_animal is None:
        raise HTTPException(409, "아직 학생을 고르지 않았어요.")
    _check_name(body.name)
    child.pet_name = body.name
    return _saved(db, child)


@router.put("/{child_id}/pin", response_model=ChildOut)
def set_pin(
    body: PinIn,
    child: Student = Depends(own_child),
    login: LoginSession = Depends(current_login),
    db: Session = Depends(get_db),
) -> ChildOut:
    """아이 비밀번호 정하기. 이미 있는 비밀번호를 바꾸는 것은 보호자만 할 수 있습니다."""
    if child.pin_hash is not None and not is_guardian(login):
        raise HTTPException(403, "보호자에게 새로 정해 달라고 해 주세요.")
    if is_weak_pin(body.pin):
        raise HTTPException(400, "같은 숫자나 이어진 숫자는 쓸 수 없어요.")
    child.pin_hash = hash_secret(body.pin)
    forget_tries(db, f"pin:{child.id}")
    return _saved(db, child)


@router.post("/{child_id}/pin/verify", response_model=CheckResult)
def verify_pin(body: PinIn, child: Student = Depends(own_child), db: Session = Depends(get_db)) -> CheckResult:
    """맞는지만 알려 줍니다. 비밀번호를 정하지 않은 아이는 항상 false."""
    key = f"pin:{child.id}"
    take_try(db, key, PIN_TRIES)
    ok = verify_secret(body.pin, child.pin_hash)
    if ok:
        forget_tries(db, key)
        db.commit()
    return CheckResult(ok=ok)


@router.delete("/{child_id}/records", status_code=204, dependencies=[Depends(guardian_login)])
def delete_records(child: Student = Depends(own_child), db: Session = Depends(get_db)) -> None:
    """아이의 수업, 판서, 설명, 시험, AI에게 보낸 기록을 모두 지웁니다. 프로필은 남습니다. 되돌릴 수 없습니다."""
    db.execute(delete(TeachingSession).where(TeachingSession.student_id == child.id))
    db.commit()


# ── 기기 연결 코드 ──────────────────────────────────────


@router.post(
    "/{child_id}/connect-code",
    status_code=201,
    response_model=ConnectCodeOut,
    dependencies=[Depends(guardian_login)],
)
def create_connect_code(child: Student = Depends(own_child), db: Session = Depends(get_db)) -> ConnectCodeOut:
    """숫자 6자리, 10분, 한 번만. 새로 받으면 앞의 코드는 못 씁니다."""
    now = now_kst()
    child_id = child.id
    db.execute(delete(ConnectCode).where((ConnectCode.student_id == child_id) | (ConnectCode.expires_at <= now)))
    db.commit()
    for _ in range(5):  # 다른 아이의 코드와 겹치면 다시 뽑습니다
        row = ConnectCode(
            student_id=child_id, code=f"{secrets.randbelow(1_000_000):06}", expires_at=now + timedelta(minutes=CODE_MINUTES)
        )
        db.add(row)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            continue
        return ConnectCodeOut(code=row.code, expires_at=row.expires_at)
    raise HTTPException(503, "코드를 만들지 못했어요. 다시 눌러 주세요.")


@connect_router.post("/connect", response_model=ConnectOut)
def connect(body: ConnectIn, db: Session = Depends(get_db)) -> ConnectOut:
    """아이 기기 연결(A6-1). 틀린 코드인지 지난 코드인지 알려 주지 않습니다."""
    take_try(db, "connect", CONNECT_TRIES)
    student_id = db.scalar(
        delete(ConnectCode)
        .where(ConnectCode.code == body.code, ConnectCode.expires_at > now_kst())
        .returning(ConnectCode.student_id)
    )
    if student_id is None:
        raise HTTPException(404, "코드가 맞지 않아요. 보호자에게 다시 물어봐요.")
    child = db.get(Student, student_id)
    login = open_login(db, child.guardian_id, child.id)
    return ConnectOut(token=login.token, expires_at=login.expires_at, child=children_out(db, [child])[0])
