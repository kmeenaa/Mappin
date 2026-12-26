"""찾는 LLM (find_evidence) 부르기와, ML의 진짜 함수가 오기 전까지 쓸 가짜 찾는 LLM.

ML의 함수는 이 모양만 지키면 그대로 바꿔 끼울 수 있습니다 (약속 문서 'LLM 함수 입출력'):

    async def find_evidence(request: dict) -> dict

    request = {"question": {"id", "prompt"},
               "relations": [{"id", "word_a", "word_b", "relation", "reason", "examples"?}],  # examples는 있을 때만
               "statements": [{"id", "source", "text"}]}       # 오래된 말부터
    return  = {"relations": [{"relation_id",
                              "relation_quote": {"statement_id", "text"} | None,
                              "reason_quote":   {"statement_id", "text"} | None,
                              "wrong_quote":    {"statement_id", "text"} | None}],
               "model": "...", "prompt_version": "..."}
"""

import asyncio
import re
import time
from collections.abc import Awaitable, Callable, Iterable
from dataclasses import dataclass

from app.models.enums import LlmCallStatus

Finder = Callable[[dict], Awaitable[dict]]


@dataclass
class FinderCall:
    """찾는 LLM을 부른 결과. 실패하면 response가 None입니다."""

    response: dict | None
    status: LlmCallStatus
    latency_ms: int
    retry_count: int
    error: str | None = None


async def call_finder(
    finder: Finder, request: dict, *, timeout: float = 8.0, retries: int = 1
) -> FinderCall:
    """시간 제한을 두고 부르고, 실패하면 retries번 더 부릅니다."""
    started = time.perf_counter()
    status, error = LlmCallStatus.ERROR, None
    for attempt in range(retries + 1):
        try:
            response = await asyncio.wait_for(finder(request), timeout=timeout)
            if not isinstance(response, dict):
                raise TypeError(f"dict가 아니라 {type(response).__name__}를 돌려줬습니다.")
            return FinderCall(response, LlmCallStatus.OK, _ms(started), attempt)
        except TimeoutError:
            status, error = LlmCallStatus.TIMEOUT, f"{timeout}초 안에 답이 없었습니다."
        except Exception as exc:  # ML 함수 안에서 난 어떤 오류든 기록만 하고 다시 시도
            status, error = LlmCallStatus.ERROR, f"{exc.__class__.__name__}: {exc}"
    return FinderCall(None, status, _ms(started), retries, error)


def _ms(started: float) -> int:
    return int((time.perf_counter() - started) * 1000)


# ── 가짜 찾는 LLM ──────────────────────────────────────

_CLAUSE_SPLIT = re.compile(r"[.,!?\n]")
_NEGATION = re.compile(r"(?:^|\s)안\s|않|아니")


class KeywordFinder:
    """단어 맞추기로 흉내 내는 가짜 찾는 LLM. 진짜 LLM이 오기 전 개발·시연용입니다.

    - 문장을 마침표·쉼표로 잘라 '말 조각'으로 봅니다.
    - 관계: 관계의 두 단어가 한 조각에 함께 나오면 그 조각을 인용합니다.
    - 이유: 이유 문장에 나오는 핵심 단어(예: 양분)와 이유의 주인공(예: 메뚜기)이 한 조각에 나오면 인용합니다.
    - 반대되는 말: 정답 관계가 아닌 두 단어를 잇거나("개구리는 벼를 먹어"), 정답 관계를 부정하면 인용합니다.
    - 여러 번 나오면 가장 나중 조각을 씁니다.
    말의 방향(누가 누구를 먹는지)은 보지 않는 등 한계가 많으니, 정확도는 진짜 LLM으로 잽니다.
    """

    model = "keyword-fake"
    prompt_version = "fake-v1"

    def __init__(self, word_terms: dict[str, Iterable[str]], correct_pairs: Iterable[tuple[str, str]]):
        self.word_terms = {word: sorted({word, *terms}, key=len, reverse=True) for word, terms in word_terms.items()}
        self.correct_pairs = {frozenset(pair) for pair in correct_pairs}
        self.relation_words = {word for pair in self.correct_pairs for word in pair}

    async def __call__(self, request: dict) -> dict:
        clauses = [
            (statement["id"], piece.strip())
            for statement in request["statements"]
            for piece in _CLAUSE_SPLIT.split(statement["text"])
            if piece.strip()
        ]
        mentioned = [self._words_in(text) for _, text in clauses]

        out = []
        for relation in request["relations"]:
            a, b = relation["word_a"], relation["word_b"]
            reason_words = self._words_in(relation["reason"]) - {a, b}
            reason_owner = {a, b} & self._words_in(relation["reason"]) or {a, b}

            relation_q = reason_q = wrong_q = None
            for (sid, text), words in zip(clauses, mentioned, strict=True):
                quote = {"statement_id": sid, "text": text}
                negated = bool(_NEGATION.search(text))
                if {a, b} <= words:
                    if negated:
                        wrong_q = quote
                    else:
                        relation_q = quote
                elif not negated and (words & {a, b}) and self._has_wrong_pair(words):
                    wrong_q = quote
                if reason_words and (words & reason_words) and (words & reason_owner) and not negated:
                    reason_q = quote
            out.append(
                {
                    "relation_id": relation["id"],
                    "relation_quote": relation_q,
                    "reason_quote": reason_q,
                    "wrong_quote": wrong_q,
                }
            )
        return {"relations": out, "model": self.model, "prompt_version": self.prompt_version}

    def _words_in(self, text: str) -> set[str]:
        return {
            word
            for word, terms in self.word_terms.items()
            if any(re.search(rf"(?:^|[^가-힣A-Za-z0-9]){re.escape(t)}", text) for t in terms)
        }

    def _has_wrong_pair(self, words: set[str]) -> bool:
        """정답 관계가 하나도 없고, 정답이 아닌 두 단어가 함께 있는 조각인지."""
        linked = sorted(words & self.relation_words)
        pairs = {frozenset((x, y)) for i, x in enumerate(linked) for y in linked[i + 1 :]}
        return bool(pairs) and not (pairs & self.correct_pairs)
