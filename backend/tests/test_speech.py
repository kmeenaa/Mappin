"""음성 인식 API 테스트. OpenAI는 부르지 않고 가짜 음성 인식을 끼웁니다."""

from types import SimpleNamespace

import pytest

from app.main import app
from app.models import Keyword
from app.speech import SpeechFailed, SpeechTimeout, audio_extension, get_transcriber, openai_transcriber


class FakeTranscriber:
    def __init__(self, text="혀랙이 현관을 타고 가", error=None):
        self.text, self.error, self.calls = text, error, []

    def __call__(self, audio: bytes, filename: str, hints: list[str]) -> str:
        self.calls.append((audio, filename, hints))
        if self.error:
            raise self.error
        return self.text


@pytest.fixture
def c4(db, lesson):
    db.add_all([
        Keyword(lesson_id=lesson.id, word="혈액", aliases=[], sound_alikes=["혀랙"]),
        Keyword(lesson_id=lesson.id, word="혈관", aliases=[], sound_alikes=["현관"]),
        Keyword(lesson_id=lesson.id, word="심장", aliases=[], sound_alikes=["신장"]),
    ])
    db.flush()
    return lesson


def _use(fake):
    app.dependency_overrides[get_transcriber] = lambda: fake
    return fake


def _post(client, lesson_id, words=("혈액", "혈관"), audio=b"fake-webm", content_type="audio/webm;codecs=opus"):
    return client.post(
        f"/lessons/{lesson_id}/stt",
        files={"audio": ("blob", audio, content_type)},
        data={"words": list(words)},
    )


def test_speech_to_text(client, c4):
    fake = _use(FakeTranscriber())
    res = _post(client, c4.id)
    assert res.status_code == 200, res.text
    assert res.json() == {
        "raw_text": "혀랙이 현관을 타고 가",
        "text": "혈액이 혈관을 타고 가",
        "changes": [
            {"heard": "혀랙", "word": "혈액", "start": 0, "end": 2},
            {"heard": "현관", "word": "혈관", "start": 4, "end": 6},
        ],
    }
    audio, filename, hints = fake.calls[0]
    assert audio == b"fake-webm" and filename == "speech.webm"
    assert hints == ["혈액", "혈관"]  # 아이가 쓴 핵심 단어만 힌트로 (심장은 안 씀)


def test_only_words_the_child_wrote_are_used(client, c4):
    fake = _use(FakeTranscriber())
    res = _post(client, c4.id, words=["혈액", "메모"])
    assert res.json()["text"] == "혈액이 현관을 타고 가"  # 판서에 없는 혈관으로는 안 바꿈
    assert fake.calls[0][2] == ["혈액"]
    res = _post(client, c4.id, words=[])
    assert res.json()["text"] == "혀랙이 현관을 타고 가" and fake.calls[1][2] == []


def test_comma_joined_words_are_split(client, c4):
    # Swagger 화면은 목록을 "혈액,혈관"처럼 한 칸에 이어 보냅니다
    fake = _use(FakeTranscriber())
    res = _post(client, c4.id, words=["혈액, 혈관", ""])
    assert res.json()["text"] == "혈액이 혈관을 타고 가"
    assert fake.calls[0][2] == ["혈액", "혈관"]


def test_audio_checks(client, c4):
    fake = _use(FakeTranscriber())
    assert _post(client, c4.id, content_type="text/plain").status_code == 415
    assert _post(client, c4.id, audio=b"").status_code == 422
    assert _post(client, c4.id, audio=b"x" * (10 * 1024 * 1024 + 1)).status_code == 413
    assert _post(client, "NOPE").status_code == 404
    assert fake.calls == []  # 잘못된 요청은 음성 인식을 부르지 않음
    # 브라우저가 형식을 비워 보내도 파일 이름으로 알아봄
    ok = client.post(f"/lessons/{c4.id}/stt", files={"audio": ("talk.m4a", b"a", "application/octet-stream")})
    assert ok.status_code == 200 and fake.calls[-1][1] == "speech.m4a"


@pytest.mark.parametrize(
    ("fake", "status"),
    [
        (None, 503),  # 키가 없음
        (FakeTranscriber(error=SpeechTimeout()), 503),
        (FakeTranscriber(error=SpeechFailed("RateLimitError")), 503),
        (FakeTranscriber(text="   "), 422),  # 아무것도 못 알아들음
    ],
)
def test_failures_have_child_friendly_messages(client, c4, fake, status):
    _use(fake)
    res = _post(client, c4.id)
    assert res.status_code == status
    detail = res.json()["detail"]
    assert "?" in detail and "Error" not in detail


@pytest.mark.parametrize(
    ("filename", "content_type", "ext"),
    [
        ("blob", "audio/webm;codecs=opus", "webm"),
        ("blob", "audio/mp4", "mp4"),
        ("a.WAV", "", "wav"),
        ("a.m4a", "application/octet-stream", "m4a"),
        ("a.txt", "text/plain", None),
        (None, None, None),
    ],
)
def test_audio_extension(filename, content_type, ext):
    assert audio_extension(filename, content_type) == ext


@pytest.mark.parametrize(
    ("answers", "heard"),
    [
        ([("뼈가 움직여", -0.01)], "뼈가 움직여"),
        ([("뼈, 근육", -0.01), ("Undang.", -1.6)], ""),  # 조용해서 힌트를 되풀이한 것
        ([("맥락: ###", -0.1), ("表。", -0.1)], ""),  # 말이 아닌 글
        ([("뼈", -0.2), ("뼈", -0.05)], "뼈"),  # 정말로 낱말 하나만 말한 것
    ],
)
def test_silence_does_not_turn_into_the_hint_words(monkeypatch, answers, heard):
    prompts = []

    def create(prompt=None, **_):
        text, score = answers[len(prompts)]
        prompts.append(prompt)
        return SimpleNamespace(text=text, logprobs=[SimpleNamespace(logprob=score)])

    client = SimpleNamespace(audio=SimpleNamespace(transcriptions=SimpleNamespace(create=create)))
    monkeypatch.setattr("openai.OpenAI", lambda **_: client)
    assert openai_transcriber("key", "model", 5)(b"a", "speech.webm", ["뼈", "근육"]) == heard
    assert prompts == ["뼈, 근육", None][: len(answers)]
