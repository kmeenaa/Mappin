"""쪽지시험 API가 쓸 LLM 함수 두 개: 찾는 LLM(find_evidence)과 말하는 LLM(speak_answer).

ANTHROPIC_API_KEY가 있으면 ML의 Claude 함수(app/llm)를 쓰고, 없으면 가짜 찾는 LLM(단어 맞추기)과
고정 문장 대사를 씁니다. 그래서 키가 없는 컴퓨터에서도 수업과 시험이 끝까지 돌아갑니다.
테스트에서는 app.dependency_overrides[get_llms]로 가짜를 끼웁니다.
"""

import asyncio
import logging
import threading
from collections.abc import Callable, Coroutine
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

from sqlalchemy.orm import Session

from app.config import get_settings
from app.judging.finder import Finder
from app.judging.service import default_finder
from app.llm.finder_claude import ClaudeFinder
from app.llm.speaker_claude import ClaudeSpeaker
from app.quiz.speaker import Speaker

log = logging.getLogger("uvicorn.error")


@dataclass
class Llms:
    finder_for: Callable[[Session, str], Finder]  # (db, 차시 id) → 찾는 LLM
    speaker: Speaker | None  # None이면 고정 문장 대사
    # 찾는 LLM이 다시 시도까지 실패했을 때 쓸 대역 (db, 차시 id) → 단어 맞추기. None이면 대역 없이 실패로 둡니다.
    fallback_for: Callable[[Session, str], Finder] | None = None


def keyword_llms() -> Llms:
    """LLM 없이 쓰는 대역: 단어 맞추기와 고정 문장 대사."""
    return Llms(finder_for=default_finder, speaker=None)


@lru_cache
def _llms_for(api_key: str | None) -> Llms:
    if not api_key:
        log.warning("ANTHROPIC_API_KEY가 없어 LLM 대신 단어 맞추기로 채점합니다.")
        return keyword_llms()
    finder = ClaudeFinder(api_key=api_key)
    return Llms(
        finder_for=lambda db, lesson_id: finder,
        speaker=ClaudeSpeaker(api_key=api_key),
        fallback_for=default_finder,
    )


def get_llms() -> Llms:
    return _llms_for((get_settings().anthropic_api_key or "").strip() or None)


# ── LLM 부르기 ────────────────────────────────────────

_loop: asyncio.AbstractEventLoop | None = None
_loop_lock = threading.Lock()


def _llm_loop() -> asyncio.AbstractEventLoop:
    global _loop
    with _loop_lock:
        if _loop is None:
            _loop = asyncio.new_event_loop()
            threading.Thread(target=_loop.run_forever, name="llm", daemon=True).start()
        return _loop


def run_llm[T](work: Coroutine[Any, Any, T]) -> T:
    """LLM을 부르는 일을 끝까지 돌리고 결과를 돌려줍니다.

    asyncio.run은 부를 때마다 이벤트 루프를 새로 만들고 닫습니다. Claude 클라이언트는 연결을 열어 두고 다시 쓰는데,
    닫힌 루프의 연결을 다시 쓰면 오류가 납니다. 그래서 LLM은 늘 켜 두는 루프 하나에서만 부릅니다.
    """
    return asyncio.run_coroutine_threadsafe(work, _llm_loop()).result()
