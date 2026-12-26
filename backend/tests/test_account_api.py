"""보호자 계정과 아이 프로필 API 테스트: 가입 → 로그인 → 아이 → 아이 비밀번호 → 기기 연결 → 삭제."""

from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.clock import now_kst
from app.models import (
    AttemptLimit,
    ConnectCode,
    Consent,
    Explanation,
    Guardian,
    LlmCall,
    LoginSession,
    Quiz,
    Student,
    TeachingSession,
)
from app.models.enums import ExplanationPurpose, InputType, LlmCallStatus, LlmRole
from app.security import hash_secret, verify_secret

PASSWORD = "forest-school-1"
VERSION = "검토 전 예시"
CONSENTS = {"terms": True, "child_data": True, "voice": True, "research": False, "friends_visibility": False}


def _signup(client, email="parent@example.com", **extra):
    body = {"name": "보호자", "email": email, "password": PASSWORD, "consents": CONSENTS, "consent_version": VERSION}
    return client.post("/auth/signup", json={**body, **extra})


def _auth(res) -> dict:
    assert res.status_code in (200, 201), res.text
    return {"headers": {"Authorization": f"Bearer {res.json()['token']}"}}


def _login(client, email="parent@example.com", password=PASSWORD):
    return client.post("/auth/login", json={"email": email, "password": password})


def _child(client, auth, nickname="별빛"):
    res = client.post("/children", json={"nickname": nickname, "teacher": "girl"}, **auth)
    assert res.status_code == 201, res.text
    return res.json()


@pytest.fixture
def parent(client) -> dict:
    return _auth(_signup(client))


@pytest.fixture
def child(client, parent) -> dict:
    return _child(client, parent)


@pytest.fixture
def child_device(client, parent, child) -> dict:
    """연결 코드로 들어온 아이 기기"""
    code = client.post(f"/children/{child['id']}/connect-code", **parent).json()["code"]
    return _auth(client.post("/connect", json={"code": code}))


# ── 가입과 로그인 ───────────────────────────────────────


def test_signup_then_login(client, db):
    assert client.post("/auth/email-check", json={"email": "parent@example.com"}).json() == {"available": True}
    first = _auth(_signup(client, email="  Parent@Example.com "))
    assert client.post("/auth/email-check", json={"email": "PARENT@example.com"}).json() == {"available": False}
    assert client.get("/children", **first).json() == []

    second = _auth(_login(client, email="parent@EXAMPLE.com"))
    assert client.post("/auth/logout", **first).status_code == 204
    assert client.get("/children", **first).status_code == 401  # 로그아웃한 기기만 끊김
    assert client.get("/children", **second).status_code == 200


def test_secrets_are_not_stored(client, db):
    token = _signup(client).json()["token"]
    guardian = db.scalar(select(Guardian).where(Guardian.email == "parent@example.com"))
    assert PASSWORD not in guardian.password_hash
    assert verify_secret(PASSWORD, guardian.password_hash)
    hashes = db.scalars(select(LoginSession.token_hash).where(LoginSession.guardian_id == guardian.id)).all()
    assert len(hashes) == 1 and token not in hashes
    assert hash_secret("1357") != hash_secret("1357")  # 같은 비밀번호도 해시가 다름


@pytest.mark.parametrize("missing", ["terms", "child_data"])
def test_signup_needs_required_consents(client, db, missing):
    assert _signup(client, consents={**CONSENTS, missing: False}).status_code == 400
    assert db.scalar(select(Guardian.id).where(Guardian.email == "parent@example.com")) is None


def test_signup_rejects_bad_input_and_same_email(client):
    assert _signup(client, name=" 김 ").status_code == 422
    assert _signup(client, email="parent").status_code == 422
    assert _signup(client, password="1234567").status_code == 422
    assert _signup(client).status_code == 201
    assert _signup(client, email="PARENT@example.com").status_code == 409


def test_login_failure_does_not_say_which(client, parent):
    wrong_password = _login(client, password="wrong-password")
    wrong_email = _login(client, email="nobody@example.com")
    assert wrong_password.status_code == wrong_email.status_code == 401
    assert wrong_password.json() == wrong_email.json()


def test_login_pauses_after_many_failures(client, db, parent):
    for _ in range(10):
        assert _login(client, password="wrong-password").status_code == 401
    assert _login(client).status_code == 429  # 맞는 비밀번호도 잠시 막힘
    assert _login(client, email="other@example.com").status_code == 401  # 다른 이메일은 그대로
    for row in db.scalars(select(AttemptLimit)):
        assert "example.com" not in row.key
        row.started_at = now_kst() - timedelta(minutes=11)
    db.flush()
    assert _login(client).status_code == 200
    assert _login(client, password="wrong-password").status_code == 401  # 성공하면 다시 처음부터 셈


def test_login_expires(client, db, parent):
    for login in db.scalars(select(LoginSession)):
        login.expires_at = now_kst() - timedelta(seconds=1)
    db.flush()
    assert client.get("/children", **parent).status_code == 401


def test_everything_needs_login(client, child):
    child_path = f"/children/{child['id']}"
    for method, path in [
        ("GET", "/children"), ("POST", "/children"), ("PATCH", child_path), ("POST", f"{child_path}/welcome"),
        ("POST", f"{child_path}/practice"), ("POST", f"{child_path}/pet"), ("PATCH", f"{child_path}/pet"),
        ("PUT", f"{child_path}/pin"), ("POST", f"{child_path}/pin/verify"), ("POST", f"{child_path}/connect-code"),
        ("DELETE", f"{child_path}/records"), ("PUT", f"/dev{child_path}/characters"), ("GET", "/consents"),
        ("PUT", "/consents/voice"), ("DELETE", "/account"), ("POST", "/auth/logout"), ("POST", "/auth/password-check"),
    ]:
        assert client.request(method, path).status_code == 401, (method, path)
        bad = {"Authorization": "Bearer nope"}
        assert client.request(method, path, headers=bad).status_code == 401, (method, path)


# ── 아이 프로필 ─────────────────────────────────────────


def test_child_profile(client, parent, child):
    path = f"/children/{child['id']}"
    assert child == {
        "id": child["id"], "nickname": "별빛", "grade": 5, "teacher": "girl", "pet": None, "has_pin": False,
        "welcomed_at": None, "practice_done_at": None, "voice_allowed": True, "friends_allowed": False,
    }
    assert client.patch(path, json={"nickname": " 토리 "}, **parent).json()["nickname"] == "토리"
    assert client.patch(path, json={"nickname": "   "}, **parent).status_code == 422
    assert client.patch(path, json={"nickname": "아홉글자가넘는별명"}, **parent).status_code == 422

    first = client.post(f"{path}/welcome", **parent).json()["welcomed_at"]
    assert first.endswith("+09:00")
    assert client.post(f"{path}/welcome", **parent).json()["welcomed_at"] == first  # 처음 본 시각이 남음
    assert client.post(f"{path}/practice", **parent).json()["practice_done_at"] is not None
    # 이 번호로 지금까지의 수업 API를 그대로 씀
    assert client.get(f"/students/{child['id']}/home").json()["student"]["nickname"] == "토리"


def test_pet_is_chosen_once_but_can_be_renamed(client, parent, child):
    path = f"/children/{child['id']}/pet"
    assert client.patch(path, json={"name": "별이"}, **parent).status_code == 409
    assert client.post(path, json={"animal": "bear", "name": "010-1234-5678"}, **parent).status_code == 422
    assert client.post(path, json={"animal": "bear", "name": "바보곰"}, **parent).status_code == 400
    assert client.post(path, json={"animal": "bear", "name": "별이"}, **parent).json()["pet"] == {
        "animal": "bear", "name": "별이",
    }
    assert client.post(path, json={"animal": "cat", "name": "나비"}, **parent).status_code == 409
    assert client.patch(path, json={"name": "달이"}, **parent).json()["pet"] == {"animal": "bear", "name": "달이"}


def test_pin(client, db, parent, child):
    path = f"/children/{child['id']}/pin"

    def verify(pin):
        return client.post(f"{path}/verify", json={"pin": pin}, **parent)

    assert verify("1357").json() == {"ok": False}  # 아직 정하지 않음
    for weak in ("1111", "1234", "4321"):
        assert client.put(path, json={"pin": weak}, **parent).status_code == 400
    assert client.put(path, json={"pin": "12a4"}, **parent).status_code == 422
    assert client.put(path, json={"pin": "1357"}, **parent).json()["has_pin"] is True
    assert "1357" not in db.get(Student, child["id"]).pin_hash.split("$")
    assert verify("1357").json() == {"ok": True}
    for _ in range(10):
        assert verify("2468").json() == {"ok": False}
    assert verify("1357").status_code == 429
    client.put(path, json={"pin": "9753"}, **parent)  # 보호자가 새로 정하면 바로 풀림
    assert verify("9753").json() == {"ok": True}


def test_other_guardians_child_looks_missing(client, parent, child):
    other = _auth(_signup(client, email="other@example.com"))
    path = f"/children/{child['id']}"
    assert client.get("/children", **other).json() == []
    for method, sub, body in [
        ("PATCH", "", {"nickname": "남의것"}), ("POST", "/welcome", None), ("POST", "/practice", None),
        ("POST", "/pet", {"animal": "bear", "name": "별이"}), ("PATCH", "/pet", {"name": "별이"}),
        ("PUT", "/pin", {"pin": "1357"}), ("POST", "/pin/verify", {"pin": "1357"}),
        ("POST", "/connect-code", None), ("DELETE", "/records", None),
    ]:
        res = client.request(method, path + sub, json=body, **other)
        assert res.status_code == 404, (method, sub, res.text)
    assert client.put(f"/dev{path}/characters", json={"teacher": "boy"}, **other).status_code == 404
    assert client.get("/children", **parent).json()[0]["nickname"] == "별빛"


def test_dev_characters_changes_only_what_is_sent(client, parent, child):
    path = f"/dev/children/{child['id']}/characters"
    pet = {"animal": "cat", "name": "나비"}
    assert client.put(path, json={"pet": pet}, **parent).json()["teacher"] == "girl"
    changed = client.put(path, json={"teacher": "boy"}, **parent).json()
    assert (changed["teacher"], changed["pet"]) == ("boy", pet)
    assert client.put(path, json={"pet": None}, **parent).json()["pet"] is None


# ── 동의 ───────────────────────────────────────────────


def test_consents_are_kept_as_history(client, db, parent, child):
    state = client.get("/consents", **parent).json()
    assert {item: s["agreed"] for item, s in state.items()} == CONSENTS
    assert all(s["version"] == VERSION for s in state.values())

    changed = client.put("/consents/voice", json={"agreed": False, "version": VERSION}, **parent).json()
    assert changed["voice"]["agreed"] is False
    assert changed["research"] == state["research"]
    assert client.get("/children", **parent).json()[0]["voice_allowed"] is False  # 끄면 바로 반영
    guardian_id = db.get(Student, child["id"]).guardian_id
    voice = select(Consent.agreed).where(Consent.guardian_id == guardian_id, Consent.item == "voice")
    assert db.scalars(voice.order_by(Consent.id)).all() == [True, False]

    assert client.put("/consents/terms", json={"agreed": False, "version": VERSION}, **parent).status_code == 409


# ── 아이 기기 ───────────────────────────────────────────


def test_connect_code_works_once(client, db, parent, child):
    path = f"/children/{child['id']}/connect-code"
    old = client.post(path, **parent).json()["code"]
    new = client.post(path, **parent).json()["code"]
    assert len(new) == 6
    if old != new:
        assert client.post("/connect", json={"code": old}).status_code == 404
    connected = client.post("/connect", json={"code": new})
    assert connected.json()["child"]["id"] == child["id"]
    again = client.post("/connect", json={"code": new})
    assert again.status_code == 404

    expired = client.post(path, **parent).json()["code"]
    db.get(ConnectCode, child["id"]).expires_at = now_kst() - timedelta(seconds=1)
    db.flush()
    late = client.post("/connect", json={"code": expired})
    assert (late.status_code, late.json()) == (404, again.json())  # 지난 코드인지 알 수 없음


def test_child_device_sees_only_that_child(client, parent, child, child_device):
    sibling = _child(client, parent, "하루")
    assert [c["id"] for c in client.get("/children", **child_device).json()] == [child["id"]]
    assert client.patch(f"/children/{sibling['id']}", json={"nickname": "바꿈"}, **child_device).status_code == 404
    assert client.patch(f"/children/{child['id']}", json={"nickname": "바꿈"}, **child_device).status_code == 200

    pin = f"/children/{child['id']}/pin"
    assert client.put(pin, json={"pin": "1357"}, **child_device).status_code == 200  # 처음은 아이가 정함
    assert client.put(pin, json={"pin": "2468"}, **child_device).status_code == 403


def test_child_device_needs_guardian_password(client, db, parent, child, child_device):
    path = f"/children/{child['id']}"
    guardian_only = [
        ("GET", "/consents", None), ("PUT", "/consents/voice", {"agreed": False, "version": VERSION}),
        ("POST", "/children", {"nickname": "하루", "teacher": "boy"}), ("POST", f"{path}/connect-code", None),
        ("DELETE", f"{path}/records", None), ("DELETE", "/account", None),
    ]
    for method, url, body in guardian_only:
        assert client.request(method, url, json=body, **child_device).status_code == 403, (method, url)
    assert client.post("/auth/password-check", json={"password": "wrong"}, **child_device).json() == {"ok": False}
    assert client.get("/consents", **child_device).status_code == 403

    sibling = _child(client, parent, "하루")
    assert client.post("/auth/password-check", json={"password": PASSWORD}, **child_device).json() == {"ok": True}
    assert client.get("/consents", **child_device).status_code == 200
    assert len(client.get("/children", **child_device).json()) == 2

    login = db.scalar(select(LoginSession).where(LoginSession.student_id == child["id"]))
    login.guardian_until = now_kst() - timedelta(seconds=1)  # 30분 뒤
    db.flush()
    assert client.get("/consents", **child_device).status_code == 403
    assert client.patch(f"/children/{sibling['id']}", json={"nickname": "바꿈"}, **child_device).status_code == 404


# ── 삭제 ───────────────────────────────────────────────


def _teach(client, db, child_id: int) -> int:
    """수업 하나와 그 수업의 설명, 시험, AI에게 보낸 기록(실패한 호출)을 만듭니다."""
    session_id = client.post("/sessions", json={"student_id": child_id, "lesson_id": "TEST_C1"}).json()["id"]
    db.add_all([
        Explanation(session_id=session_id, purpose=ExplanationPurpose.LESSON, input_type=InputType.TEXT, final_text="말"),
        Quiz(session_id=session_id, round_no=1, due_date=now_kst().date()),
        LlmCall(session_id=session_id, role=LlmRole.FINDER, model="m", prompt_version="v",
                request={"statements": ["아이의 말"]}, status=LlmCallStatus.ERROR),
    ])
    db.flush()
    return session_id


def _left(db, session_ids) -> list[int]:
    db.expire_all()
    return [
        db.scalar(select(func.count()).select_from(model).where(column.in_(session_ids)))
        for model, column in [
            (TeachingSession, TeachingSession.id), (Explanation, Explanation.session_id),
            (Quiz, Quiz.session_id), (LlmCall, LlmCall.session_id),
        ]
    ]


def test_delete_records_keeps_profile_and_siblings(client, db, lesson, parent, child):
    sibling = _child(client, parent, "하루")
    mine, others = _teach(client, db, child["id"]), _teach(client, db, sibling["id"])
    assert client.delete(f"/children/{child['id']}/records", **parent).status_code == 204
    assert _left(db, [mine]) == [0, 0, 0, 0]
    assert _left(db, [others]) == [1, 1, 1, 1]
    assert len(client.get("/children", **parent).json()) == 2


def test_delete_account_removes_everything(client, db, lesson, parent, child, child_device):
    session_id = _teach(client, db, child["id"])
    guardian_id = db.get(Student, child["id"]).guardian_id
    assert client.delete("/account", **parent).status_code == 204
    assert _left(db, [session_id]) == [0, 0, 0, 0]
    for model in (Student, Consent, LoginSession):
        count = select(func.count()).select_from(model).where(model.guardian_id == guardian_id)
        assert db.scalar(count) == 0, model
    assert client.get("/children", **child_device).status_code == 401
    assert _login(client).status_code == 401
    assert _signup(client).status_code == 201  # 같은 이메일로 다시 가입할 수 있음
