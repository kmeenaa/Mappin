"""쪽지시험 API가 쓸 LLM 함수 두 개. ML의 진짜 함수가 오면 get_llms만 바꾸면 됩니다.

테스트에서는 app.dependency_overrides[get_llms]로 가짜를 끼웁니다.
"""

from collections.abc import Callable
from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.judging.finder import Finder
from app.judging.service import default_finder
from app.quiz.speaker import Speaker


@dataclass
class Llms:
    finder_for: Callable[[Session, str], Finder]  # (db, 차시 id) → 찾는 LLM
    speaker: Speaker | None  # None이면 고정 문장 대사


def get_llms() -> Llms:
    return Llms(finder_for=default_finder, speaker=None)
