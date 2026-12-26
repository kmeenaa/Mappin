"""비밀번호 해시와 로그인 토큰. 원본은 저장하지도 로그에 남기지도 않습니다."""

import base64
import hashlib
import hmac
import secrets

# scrypt의 계산량. 해시마다 함께 적어 두므로, 나중에 올려도 예전 비밀번호로 계속 로그인할 수 있습니다.
_N, _R, _P = 2**14, 8, 1


def _scrypt(secret: str, salt: bytes, n: int, r: int, p: int) -> bytes:
    return hashlib.scrypt(secret.encode(), salt=salt, n=n, r=r, p=p, maxmem=256 * n * r, dklen=32)


def hash_secret(secret: str) -> str:
    salt = secrets.token_bytes(16)
    digest = _scrypt(secret, salt, _N, _R, _P)
    return "$".join(["scrypt", str(_N), str(_R), str(_P), *(base64.b64encode(b).decode() for b in (salt, digest))])


def verify_secret(secret: str, stored: str | None) -> bool:
    """맞는지 확인합니다. stored가 None이어도 같은 시간을 써서, 가입한 이메일인지 응답 시간으로 알 수 없게 합니다."""
    if stored is None:
        _scrypt(secret, b"0" * 16, _N, _R, _P)
        return False
    _, n, r, p, salt, digest = stored.split("$")
    actual = _scrypt(secret, base64.b64decode(salt), int(n), int(r), int(p))
    return hmac.compare_digest(actual, base64.b64decode(digest))


def new_token() -> str:
    return secrets.token_urlsafe(32)


def fingerprint(value: str) -> str:
    """토큰처럼 추측할 수 없는 값을 찾기용으로 바꿉니다. 짧은 비밀번호에는 쓰지 않습니다."""
    return hashlib.sha256(value.encode()).hexdigest()
