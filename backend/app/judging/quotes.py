"""인용 검사: 찾는 LLM이 인용한 글자가 아이의 말에 정말 있는지 확인합니다.

LLM은 가끔 아이가 하지 않은 말을 지어냅니다. 그런 인용은 버립니다.
띄어쓰기와 문장부호 차이만 봐주고, 글자는 같아야 합니다 (약속 문서 정해야 할 질문 8번의 제안).
"""

import re
from dataclasses import dataclass

from app.judging.statements import Statement

_IGNORED = re.compile(r"[\s.,!?~·…'\"“”‘’()\[\]{}:;\-–—<>→]+")


def normalize(text: str) -> str:
    return _IGNORED.sub("", text)


def split_words(text: str) -> list[str]:
    """띄어쓰기와 문장부호로 나눈 낱말들."""
    return [word for word in _IGNORED.split(text) if word]


@dataclass(frozen=True)
class Quote:
    """확인을 통과한 인용. pos = (몇 번째 문장, 그 문장 안의 위치). 클수록 나중에 한 말."""

    statement_id: str
    text: str
    pos: tuple[int, int]

    def as_evidence(self) -> dict:
        return {"statement_id": self.statement_id, "text": self.text}


def locate(quote: object, statements: list[Statement]) -> Quote | None:
    """인용을 문장 목록에서 찾습니다. 없으면 None.

    LLM이 문장 번호를 잘못 적는 일이 있어서, 적힌 문장에 없으면 다른 문장에서도 찾습니다.
    여러 곳에 있으면 가장 나중에 한 말을 씁니다.
    """
    if not isinstance(quote, dict):
        return None
    text = quote.get("text")
    if not isinstance(text, str):
        return None
    needle = normalize(text)
    if not needle:
        return None

    named = quote.get("statement_id")
    order = sorted(
        range(len(statements)),
        key=lambda i: (statements[i].id != named, -i),
    )
    for i in order:
        offset = normalize(statements[i].text).rfind(needle)
        if offset >= 0:
            return Quote(statement_id=statements[i].id, text=text.strip(), pos=(i, offset))
    return None
