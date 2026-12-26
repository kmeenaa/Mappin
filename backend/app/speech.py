"""음성을 글로 바꿉니다 (OpenAI 음성 인식).

- 2026-12-24 실험에서 OpenAI(gpt-4o-transcribe)에 핵심 단어 힌트를 넣은 방식이 가장 정확하고 빨랐습니다
  (핵심 단어 98.2%, 0.9초). 브라우저 음성 인식은 76%였습니다. backend/experiments/ 참고.
- 음성은 메모리에서 OpenAI로 보내기만 하고, 서버에 저장하지도 로그에 남기지도 않습니다.
- 힌트로는 아이가 판서에 쓴 핵심 단어만 보냅니다. 쓰지 않은 정답 낱말 쪽으로 기울지 않게 하려는 것입니다.
- 아무 말도 안 하면 OpenAI가 힌트 단어를 그대로 되풀이합니다. 아이가 하지 않은 말이 설명으로 저장되지 않게,
  힌트 단어만 나오거나 말이 아닌 글이 나오면 힌트 없이 한 번 더 듣고, 그때 확신이 낮으면 빈 글(안 들림)을 돌려줍니다.
- 다른 서비스(예: 국내 서버인 CLOVA)로 바꾸려면 Transcriber 모양의 함수를 만들고 get_transcriber만 바꾸면 됩니다.
  테스트에서는 app.dependency_overrides[get_transcriber]로 가짜를 끼웁니다.
"""

import re
from collections.abc import Callable
from functools import lru_cache

from app.config import get_settings
from app.judging.quotes import normalize

# (음성 바이트, 파일 이름(확장자로 형식을 알림), 힌트 단어들) → 받아 적은 글
Transcriber = Callable[[bytes, str, list[str]], str]

# OpenAI가 받는 형식. 브라우저 녹음은 보통 webm(크롬)이나 mp4(사파리)입니다.
AUDIO_TYPES = {
    "audio/webm": "webm",
    "video/webm": "webm",
    "audio/ogg": "ogg",
    "audio/mp4": "mp4",
    "video/mp4": "mp4",
    "audio/x-m4a": "m4a",
    "audio/m4a": "m4a",
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/wave": "wav",
    "audio/flac": "flac",
}
# 힌트 없이 들었을 때 조용한 녹음의 평균 로그 확률은 -1.5보다 낮고 또렷한 말은 0에 가까웠습니다 (2026-12-26 확인)
MIN_CONFIDENCE = -1.0
AUDIO_EXTENSIONS = frozenset(AUDIO_TYPES.values()) | {"mpeg", "mpga"}


class SpeechTimeout(Exception):
    """음성 인식이 정해진 시간 안에 끝나지 않음."""


class SpeechFailed(Exception):
    """음성 인식 서비스가 실패함. 메시지에 서비스가 돌려준 내용은 담지 않습니다."""


def audio_extension(filename: str | None, content_type: str | None) -> str | None:
    """올린 파일의 형식(확장자). 모르는 형식이면 None."""
    kind = (content_type or "").split(";")[0].strip().lower()
    if kind in AUDIO_TYPES:
        return AUDIO_TYPES[kind]
    ext = (filename or "").rsplit(".", 1)[-1].lower() if "." in (filename or "") else ""
    return ext if ext in AUDIO_EXTENSIONS else None


def is_speech(text: str) -> bool:
    """아이의 말로 볼 수 있는 글인지. 조용할 때 나오는 다른 나라 글자나 "맥락: ###" 같은 글을 거릅니다."""
    return "#" not in text and re.search(r"[가-힣0-9]", text) is not None


def only_hints(text: str, hints: list[str]) -> bool:
    """받아 적은 글이 힌트 단어로만 되어 있는지 (띄어쓰기와 문장부호는 무시)."""
    rest = normalize(text)
    for hint in sorted((normalize(h) for h in hints), key=len, reverse=True):
        rest = rest.replace(hint, " ") if hint else rest
    return not rest.strip()


def openai_transcriber(api_key: str, model: str, timeout: float) -> Transcriber:
    import openai

    client = openai.OpenAI(api_key=api_key, max_retries=0, timeout=timeout)

    def listen(audio: bytes, filename: str, hints: list[str]) -> tuple[str, float]:
        """받아 적은 글과 평균 로그 확률(0에 가까울수록 확신)."""
        extra = {"prompt": ", ".join(hints)} if hints else {}
        try:
            res = client.audio.transcriptions.create(
                model=model, file=(filename, audio), language="ko", include=["logprobs"], **extra
            )
        except openai.APITimeoutError as e:
            raise SpeechTimeout from e
        except openai.OpenAIError as e:
            raise SpeechFailed(type(e).__name__) from e
        scores = [token.logprob for token in res.logprobs or []]
        return res.text, sum(scores) / len(scores) if scores else 0.0

    def transcribe(audio: bytes, filename: str, hints: list[str]) -> str:
        if hints:
            text, _ = listen(audio, filename, hints)
            if is_speech(text) and not only_hints(text, hints):
                return text
        text, confidence = listen(audio, filename, [])
        return text if is_speech(text) and confidence >= MIN_CONFIDENCE else ""

    return transcribe


@lru_cache
def _default_transcriber() -> Transcriber | None:
    s = get_settings()
    if not s.openai_api_key:
        return None
    return openai_transcriber(s.openai_api_key, s.openai_stt_model, s.stt_timeout_seconds)


def get_transcriber() -> Transcriber | None:
    """None이면 음성 인식을 쓸 수 없습니다 (OPENAI_API_KEY가 없음)."""
    return _default_transcriber()
