"""ML의 LLM 함수(app.llm)가 약속한 입출력 모양을 지키는지 확인합니다.

실제 API는 부르지 않고 가짜 클라이언트를 끼웁니다 (키와 네트워크가 필요 없음).
"""

import asyncio
import json
from types import SimpleNamespace

import pytest

import app.llm as llm
from app.llm.finder_claude import ClaudeFinder
from app.llm.speaker_claude import ClaudeSpeaker

FINDER_REQUEST = {
    "question": {"id": "Q1", "prompt": "벼가 만든 양분은 어떤 순서로 뱀까지 전해질까?"},
    "relations": [
        {"id": "R1", "word_a": "벼", "word_b": "메뚜기", "relation": "벼는 메뚜기에게 먹힌다",
         "reason": "메뚜기는 스스로 양분을 만들지 못해 식물을 먹어야 하기 때문"}
    ],
    "statements": [
        {"id": "s1", "source": "board", "text": "벼 -먹혀요-> 메뚜기"},
        {"id": "s2", "source": "speech", "text": "메뚜기는 스스로 양분을 못 만들어서 벼 잎을 먹어."},
    ],
}

SPEAKER_REQUEST = {
    "question": {"prompt": "벼가 만든 양분은 어떤 순서로 뱀까지 전해질까?", "qtype": "multiple_choice",
                 "choices": {"ㄱ": "벼 → 개구리 → 뱀", "ㄴ": "벼 → 메뚜기 → 개구리 → 뱀"}},
    "state": "correct",
    "quotes": ["메뚜기는 스스로 양분을 못 만들어서 벼 잎을 먹어"],
}


class FakeMessages:
    def __init__(self, output: dict, stop_reason: str = "end_turn"):
        self.output, self.stop_reason, self.calls = output, stop_reason, []

    async def create(self, **kwargs):
        self.calls.append(kwargs)
        return SimpleNamespace(
            stop_reason=self.stop_reason,
            content=[SimpleNamespace(type="thinking"), SimpleNamespace(type="text", text=json.dumps(self.output))],
            usage=SimpleNamespace(input_tokens=100, output_tokens=20),
        )


def _with_fake(obj, output, stop_reason="end_turn"):
    obj.client = SimpleNamespace(messages=FakeMessages(output, stop_reason))
    return obj


def test_find_evidence_keeps_contract(monkeypatch):
    finder = _with_fake(ClaudeFinder(model="claude-haiku-5-5"), {"relations": [{
        "relation_id": "R1",
        "relation_quote": {"statement_id": "s2", "text": "벼 잎을 먹어"},
        "reason_quote": {"statement_id": "s2", "text": "스스로 양분을 못 만들어서"},
        "wrong_quote": {"statement_id": "", "text": ""},
    }]})
    monkeypatch.setattr(llm, "_finder", finder)

    result = asyncio.run(llm.find_evidence(FINDER_REQUEST))

    assert result["relations"] == [{
        "relation_id": "R1",
        "relation_quote": {"statement_id": "s2", "text": "벼 잎을 먹어"},
        "reason_quote": {"statement_id": "s2", "text": "스스로 양분을 못 만들어서"},
        "wrong_quote": None,  # 빈 인용은 None
    }]
    assert result["model"] == "claude-haiku-5-5"
    assert result["prompt_version"].startswith("finder-")
    sent = finder.client.messages.calls[0]
    assert "메뚜기는 스스로 양분을" in sent["messages"][0]["content"]


def test_speak_answer_keeps_contract_and_gets_no_answer_key(monkeypatch):
    speaker = _with_fake(ClaudeSpeaker(model="claude-haiku-5-5"),
                         {"check": "...", "answer": " ㄴ ", "reason": "메뚜기가 벼를 먹는다고 배웠어요."})
    monkeypatch.setattr(llm, "_speaker", speaker)

    result = asyncio.run(llm.speak_answer(SPEAKER_REQUEST))

    assert result["answer"] == "ㄴ"
    assert result["reason"] == "메뚜기가 벼를 먹는다고 배웠어요."
    assert result["prompt_version"].startswith("speaker-")
    assert "check" not in result  # 모델이 따져 본 내용은 백엔드로 넘기지 않음


@pytest.mark.parametrize("stop_reason", ["refusal", "max_tokens"])
def test_failures_raise_so_backend_can_retry(stop_reason):
    finder = _with_fake(ClaudeFinder(model="claude-haiku-5-5"), {"relations": []}, stop_reason)
    with pytest.raises(RuntimeError):
        asyncio.run(finder(FINDER_REQUEST))
