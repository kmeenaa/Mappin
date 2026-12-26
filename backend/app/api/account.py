"""보호자 계정: 가입, 로그인, 동의, 탈퇴. 그리고 다른 API가 쓰는 '누가 요청했는지' 확인."""

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.attempts import forget_tries, take_try
from app.clock import now_kst
from app.db import get_db
from app.models import Consent, Guardian, LoginSession, Student
from app.models.enums import ConsentItem
from app.schemas import (
    CheckResult,
    ConsentIn,
    ConsentState,
    EmailCheckIn,
    EmailCheckOut,
    LoginIn,
    PasswordIn,
    SignupIn,
    TokenOut,
)
from app.security import fingerprint, hash_secret, new_token, verify_secret

router = APIRouter(tags=["보호자 계정"])

LOGIN_DAYS = 30
GUARDIAN_MINUTES = 30  # 아이 기기에서 보호자 비밀번호를 확인한 뒤 보호자 기능을 쓸 수 있는 시간
PASSWORD_TRIES = 10
REQUIRED_CONSENTS = {ConsentItem.TERMS, ConsentItem.CHILD_DATA}

_bearer = HTTPBearer(auto_error=False, description="로그인하면 받는 token")


# ── 누가 요청했는지 ─────────────────────────────────────


def current_login(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer), db: Session = Depends(get_db)
) -> LoginSession:
    """요청에 붙은 토큰으로 로그인을 찾습니다. 없거나 30일이 지났으면 401."""
    login = None
    if credentials is not None:
        login = db.scalar(
            select(LoginSession).where(
                LoginSession.token_hash == fingerprint(credentials.credentials), LoginSession.expires_at > now_kst()
            )
        )
    if login is None:
        raise HTTPException(401, "다시 로그인해 주세요.")
    return login


def is_guardian(login: LoginSession) -> bool:
    """보호자가 로그인한 기기이거나, 아이 기기에서 방금 보호자 비밀번호를 확인했는지"""
    return login.student_id is None or (login.guardian_until is not None and login.guardian_until > now_kst())


def guardian_login(login: LoginSession = Depends(current_login)) -> LoginSession:
    if not is_guardian(login):
        raise HTTPException(403, "보호자 비밀번호를 먼저 확인해 주세요.")
    return login


def own_child(child_id: int, login: LoginSession = Depends(current_login), db: Session = Depends(get_db)) -> Student:
    """이 로그인으로 볼 수 있는 아이인지 확인합니다. 남의 아이면 없는 아이와 똑같이 404."""
    child = db.get(Student, child_id)
    if (
        child is None
        or child.guardian_id != login.guardian_id
        or (child.id != login.student_id and not is_guardian(login))
    ):
        raise HTTPException(404, "아이를 찾을 수 없습니다.")
    return child


def open_login(db: Session, guardian_id: int, student_id: int | None = None) -> TokenOut:
    """새 로그인을 만들고 토큰을 돌려줍니다(저장까지 함). 지난 로그인은 이때 치웁니다."""
    db.execute(
        delete(LoginSession).where(LoginSession.guardian_id == guardian_id, LoginSession.expires_at <= now_kst())
    )
    token = new_token()
    expires_at = now_kst() + timedelta(days=LOGIN_DAYS)
    db.add(
        LoginSession(
            token_hash=fingerprint(token), guardian_id=guardian_id, student_id=student_id, expires_at=expires_at
        )
    )
    db.commit()
    return TokenOut(token=token, expires_at=expires_at)


def consents_of(db: Session, guardian_id: int) -> dict[ConsentItem, ConsentState]:
    rows = db.scalars(select(Consent).where(Consent.guardian_id == guardian_id).order_by(Consent.id))
    return {row.item: ConsentState(agreed=row.agreed, version=row.version, at=row.created_at) for row in rows}


# ── 가입과 로그인 ───────────────────────────────────────


@router.post("/auth/email-check", response_model=EmailCheckOut)
def check_email(body: EmailCheckIn, db: Session = Depends(get_db)) -> EmailCheckOut:
    """가입할 수 있는 이메일인지. 이미 있으면 화면이 로그인을 안내합니다."""
    return EmailCheckOut(available=db.scalar(select(Guardian.id).where(Guardian.email == body.email)) is None)


@router.post("/auth/signup", status_code=201, response_model=TokenOut)
def sign_up(body: SignupIn, db: Session = Depends(get_db)) -> TokenOut:
    """보호자 계정과 동의 기록을 만들고 바로 로그인합니다. 필수 항목에 동의하지 않으면 아무것도 저장하지 않습니다."""
    agreed = body.consents.model_dump()
    if not all(agreed[item.value] for item in REQUIRED_CONSENTS):
        raise HTTPException(400, "필수 항목에 동의해야 가입할 수 있어요.")
    guardian = Guardian(name=body.name, email=body.email, password_hash=hash_secret(body.password))
    db.add(guardian)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "이미 가입한 이메일이에요. 로그인해 주세요.") from None
    now = now_kst()
    db.add_all(
        Consent(
            guardian_id=guardian.id, item=item, agreed=agreed[item.value], version=body.consent_version, created_at=now
        )
        for item in ConsentItem
    )
    return open_login(db, guardian.id)


@router.post("/auth/login", response_model=TokenOut)
def log_in(body: LoginIn, db: Session = Depends(get_db)) -> TokenOut:
    """로그인. 실패해도 이메일과 비밀번호 중 무엇이 틀렸는지 알려 주지 않습니다."""
    key = f"login:{fingerprint(body.email)}"
    take_try(db, key, PASSWORD_TRIES)
    guardian = db.scalar(select(Guardian).where(Guardian.email == body.email))
    if not verify_secret(body.password, guardian.password_hash if guardian else None):
        raise HTTPException(401, "이메일이나 비밀번호가 맞지 않아요.")
    forget_tries(db, key)
    return open_login(db, guardian.id)


@router.post("/auth/logout", status_code=204)
def log_out(login: LoginSession = Depends(current_login), db: Session = Depends(get_db)) -> None:
    db.delete(login)
    db.commit()


@router.post("/auth/password-check", response_model=CheckResult)
def check_password(
    body: PasswordIn, login: LoginSession = Depends(current_login), db: Session = Depends(get_db)
) -> CheckResult:
    """'아이 추가'와 '보호자 화면' 앞에서 보호자 비밀번호를 다시 확인합니다.

    연결 코드로 들어온 아이 기기에서 맞히면 30분 동안만 보호자 기능을 쓸 수 있습니다.
    """
    key = f"password:{login.guardian_id}"
    take_try(db, key, PASSWORD_TRIES)
    ok = verify_secret(body.password, db.get(Guardian, login.guardian_id).password_hash)
    if ok:
        forget_tries(db, key)
        if login.student_id is not None:
            login.guardian_until = now_kst() + timedelta(minutes=GUARDIAN_MINUTES)
        db.commit()
    return CheckResult(ok=ok)


# ── 동의와 탈퇴 ─────────────────────────────────────────


@router.get("/consents", response_model=dict[ConsentItem, ConsentState])
def read_consents(
    login: LoginSession = Depends(guardian_login), db: Session = Depends(get_db)
) -> dict[ConsentItem, ConsentState]:
    return consents_of(db, login.guardian_id)


@router.put("/consents/{item}", response_model=dict[ConsentItem, ConsentState])
def change_consent(
    item: ConsentItem,
    body: ConsentIn,
    login: LoginSession = Depends(guardian_login),
    db: Session = Depends(get_db),
) -> dict[ConsentItem, ConsentState]:
    """선택 항목을 켜고 끕니다. 앞의 기록을 고치지 않고 새로 쌓습니다."""
    if item in REQUIRED_CONSENTS:
        raise HTTPException(409, "이 동의는 끌 수 없어요.")
    db.add(
        Consent(
            guardian_id=login.guardian_id, item=item, agreed=body.agreed, version=body.version, created_at=now_kst()
        )
    )
    db.commit()
    return consents_of(db, login.guardian_id)


@router.delete("/account", status_code=204)
def delete_account(login: LoginSession = Depends(guardian_login), db: Session = Depends(get_db)) -> None:
    """탈퇴. 보호자, 아이, 수업과 시험, AI에게 보낸 기록까지 모두 지웁니다. 되돌릴 수 없습니다."""
    db.execute(delete(Guardian).where(Guardian.id == login.guardian_id))
    db.commit()
