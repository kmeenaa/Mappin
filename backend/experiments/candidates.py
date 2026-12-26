"""실험 A에서 비교할 찾는 LLM 후보 목록.

후보 하나 = (차시 콘텐츠를 받아) find_evidence 모양의 함수를 돌려주는 만들기 함수.
새 후보를 넣을 때는 아래 CANDIDATES에 한 줄 추가합니다.

비용 계산: 후보 함수가 응답에 "usage": {"input_tokens": n, "output_tokens": m}을 넣으면
PRICES_KRW_PER_1M의 값으로 사례당 비용을 계산합니다. 값이 없으면 비용은 비워 둡니다.
"""

from collections.abc import Callable
from dataclasses import dataclass

from app.judging.cases import LessonContent
from app.judging.finder import Finder


@dataclass
class Candidate:
    name: str  # 기록표의 '후보' 칸
    make: Callable[[LessonContent], Finder]
    # 100만 토큰당 원화 가격 (입력, 출력). 모르면 None
    price_krw_per_1m: tuple[float, float] | None = None


KRW_PER_USD = 1400  # 비용 환산용 가정 환율. 기록표에 이 값을 함께 적습니다.


def _usd(price_in: float, price_out: float) -> tuple[float, float]:
    return (price_in * KRW_PER_USD, price_out * KRW_PER_USD)


def _baseline(content: LessonContent) -> Finder:
    return content.finder()  # 지금 서비스에 들어 있는 가짜 함수 (단어 맞추기)


def _claude(model: str, thinking: bool = True):
    def make(content: LessonContent) -> Finder:
        from app.llm.finder_claude import ClaudeFinder

        return ClaudeFinder(model=model, thinking=thinking)

    return make


def _openai(model: str, base_url: str | None = None, reasoning_effort: str | None = "low"):
    def make(content: LessonContent) -> Finder:
        from app.llm.finder_openai import OpenAIFinder

        return OpenAIFinder(model=model, base_url=base_url, reasoning_effort=reasoning_effort)

    return make


# 카나나: Colab 등에서 vLLM으로 띄운 OpenAI 방식 주소 (기본: 같은 컴퓨터의 8000번). LLM_BASE_URL로 바꿀 수 있음
import os as _os

KANANA_URL = _os.environ.get("LLM_BASE_URL", "http://localhost:8000/v1")


# 개발용 V1~V9로만 정한 기준값 (python -m experiments.tune_embedding, 2026-12-23, 개발용 정확도 77.8%)
EMBEDDING_THRESHOLDS = {"relation": 0.775, "reason": 0.8}


def _embedding(content: LessonContent) -> Finder:
    from experiments.embedding_finder import EmbeddingFinder

    return EmbeddingFinder(EMBEDDING_THRESHOLDS["relation"], EMBEDDING_THRESHOLDS["reason"])


CANDIDATES: dict[str, Candidate] = {
    "baseline": Candidate("기준선", _baseline, (0, 0)),
    "embedding": Candidate("임베딩", _embedding, (0, 0)),  # 내 컴퓨터에서 돌아가므로 API 비용 0
    # API 후보: Claude. 가격은 100만 토큰당 달러 (입력, 출력)
    "claude-haiku": Candidate("API 후보: Claude Haiku 5.5", _claude("claude-haiku-5-5"), _usd(0.10, 0.50)),
    "claude-haiku-nothink": Candidate(
        "API 후보: Claude Haiku 5.5 (생각 끔)", _claude("claude-haiku-5-5", thinking=False), _usd(0.10, 0.50)
    ),
    "claude-sonnet": Candidate("API 후보: Claude Sonnet 5.5", _claude("claude-sonnet-5-5"), _usd(2.00, 10.00)),
    # API 후보: GPT 소형. OpenAI 가격표의 일반 요금 (2026-12-23 사용자 확인). Batch 할인은 실시간 판정에 못 써서 넣지 않음
    "gpt-mini": Candidate("API 후보: GPT-5.4 mini", _openai("gpt-5.4-mini"), _usd(0.75, 4.50)),
    # 카나나 (학습 없이). 내 GPU에서 돌리므로 API 비용 0 (GPU 사용료는 따로 기록)
    "kanana-3b": Candidate(
        "카나나 3B", _openai("kakaocorp/kanana-2-3b-instruct", KANANA_URL, reasoning_effort=None), (0, 0)
    ),
    "kanana-1.3b": Candidate(
        "카나나 1.3B", _openai("kakaocorp/kanana-2-1.3b-instruct", KANANA_URL, reasoning_effort=None), (0, 0)
    ),
    # 카나나 3B + SFT(LoRA). vLLM에 --lora-modules kanana-3b-sft=... 로 띄운 어댑터 이름 (experiments/sft/train_lora.py)
    "kanana-3b-sft": Candidate(
        "카나나 3B + SFT", _openai("kanana-3b-sft", KANANA_URL, reasoning_effort=None), (0, 0)
    ),
}


# ── 실험 B: 말하는 LLM 후보 ─────────────────────────────
# 후보 하나 = speak_answer 모양의 함수를 돌려주는 만들기 함수. 기준선(고정 문장)은 speaker_eval.py가 직접 처리합니다.


def _claude_speaker(model: str, thinking: bool = True):
    def make():
        from app.llm.speaker_claude import ClaudeSpeaker

        return ClaudeSpeaker(model=model, thinking=thinking)

    return make


def _openai_speaker(model: str, base_url: str | None = None, reasoning_effort: str | None = "low"):
    def make():
        from app.llm.speaker_openai import OpenAISpeaker

        return OpenAISpeaker(model=model, base_url=base_url, reasoning_effort=reasoning_effort)

    return make


@dataclass
class SpeakerCandidate:
    name: str
    make: Callable[[], object] | None  # None = 기준선 (고정 문장)
    price_krw_per_1m: tuple[float, float] | None = None


SPEAKER_CANDIDATES: dict[str, SpeakerCandidate] = {
    "baseline": SpeakerCandidate("기준선 (고정 문장)", None, (0, 0)),
    "claude-haiku": SpeakerCandidate("API 후보: Claude Haiku 5.5", _claude_speaker("claude-haiku-5-5"), _usd(0.10, 0.50)),
    "claude-haiku-nothink": SpeakerCandidate(
        "API 후보: Claude Haiku 5.5 (생각 끔)", _claude_speaker("claude-haiku-5-5", thinking=False), _usd(0.10, 0.50)
    ),
    "claude-sonnet": SpeakerCandidate("API 후보: Claude Sonnet 5.5", _claude_speaker("claude-sonnet-5-5"), _usd(2.00, 10.00)),
    "gpt-mini": SpeakerCandidate("API 후보: GPT-5.4 mini", _openai_speaker("gpt-5.4-mini"), _usd(0.75, 4.50)),
    "kanana-3b": SpeakerCandidate(
        "카나나 3B", _openai_speaker("kakaocorp/kanana-2-3b-instruct", KANANA_URL, reasoning_effort=None), (0, 0)
    ),
    "kanana-1.3b": SpeakerCandidate(
        "카나나 1.3B", _openai_speaker("kakaocorp/kanana-2-1.3b-instruct", KANANA_URL, reasoning_effort=None), (0, 0)
    ),
}
