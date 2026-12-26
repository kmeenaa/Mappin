"""쪽지시험이 쓸 LLM 고르기와, 진짜 Claude SDK로 부르는 길을 확인합니다.

이 컴퓨터에 띄운 가짜 서버로 보내므로 키도 돈도 들지 않습니다.
"""

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from types import SimpleNamespace

import pytest

import app.quiz.llms as llms
from app.judging.finder import KeywordFinder, call_finder
from app.llm.finder_claude import ClaudeFinder
from app.llm.speaker_claude import ClaudeSpeaker
from app.models.enums import LlmCallStatus

REQUEST = {"question": {"prompt": "벼는 메뚜기에게 먹힌다."}, "relations": [], "statements": []}


@pytest.fixture
def claude_server(monkeypatch):
    """Claude API인 척하는 서버. seen에 받은 키와 연결 번호를 적습니다. status를 바꾸면 실패를 흉내 냅니다."""
    state = SimpleNamespace(seen=[], status=200)

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"  # 연결을 열어 두고 다시 씁니다

        def do_POST(self):
            self.rfile.read(int(self.headers["content-length"]))
            state.seen.append((self.headers["authorization"], self.client_address[1]))
            body = json.dumps({
                "id": "msg_1", "type": "message", "role": "assistant", "model": "claude-haiku-5-5",
                "content": [{"type": "text", "text": '{"relations": []}'}],
                "stop_reason": "end_turn", "stop_sequence": None,
                "usage": {"input_tokens": 10, "output_tokens": 5},
            }).encode()
            self.send_response(state.status)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.setenv("ANTHROPIC_BASE_URL", f"http://127.0.0.1:{server.server_port}")
    yield state
    server.shutdown()


def _use_key(monkeypatch, key):
    monkeypatch.setattr(llms, "get_settings", lambda: SimpleNamespace(anthropic_api_key=key))


@pytest.mark.parametrize("key", [None, "", "  "])
def test_without_key_uses_keyword_matching(monkeypatch, key):
    _use_key(monkeypatch, key)
    chosen = llms.get_llms()
    assert chosen.finder_for is llms.default_finder and chosen.speaker is None


def test_with_key_uses_claude(monkeypatch):
    _use_key(monkeypatch, "test-key-choose")
    chosen = llms.get_llms()
    finder = chosen.finder_for(None, "C2")
    assert isinstance(finder, ClaudeFinder) and not isinstance(finder, KeywordFinder)
    assert isinstance(chosen.speaker, ClaudeSpeaker)
    assert llms.get_llms() is chosen  # 요청마다 새로 만들지 않고 연결을 다시 씁니다


def test_claude_can_be_called_again_and_again(monkeypatch, claude_server):
    _use_key(monkeypatch, "test-key-reuse")
    finder = llms.get_llms().finder_for(None, "C2")
    for _ in range(3):
        call = llms.run_llm(call_finder(finder, REQUEST, retries=0))
        assert call.status == LlmCallStatus.OK, call.error
        assert call.response["relations"] == []
    assert {key for key, _ in claude_server.seen} == {"Bearer test-key-reuse"}
    assert len({port for _, port in claude_server.seen}) == 1  # 연결 하나를 계속 씀


def test_claude_error_is_recorded_not_raised(monkeypatch, claude_server):
    _use_key(monkeypatch, "test-key-error")
    claude_server.status = 500
    finder = llms.get_llms().finder_for(None, "C2")
    call = llms.run_llm(call_finder(finder, REQUEST, retries=1))
    assert call.response is None and call.status == LlmCallStatus.ERROR
    assert len(claude_server.seen) == 2  # 다시 시도는 백엔드가 한 번만 (SDK는 하지 않음)
    assert finder.model == "claude-haiku-5-5" and finder.prompt_version.startswith("finder-")
