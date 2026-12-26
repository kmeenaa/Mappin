"""찾는 LLM - Claude(Anthropic API)로 부르는 find_evidence.

    finder = ClaudeFinder(model="claude-haiku-5-5")
    result = await finder(request)      # = find_evidence(request)

인증: ANTHROPIC_API_KEY 환경 변수 (또는 `ant auth login`). 키는 코드와 저장소에 넣지 않습니다.
참고: 최신 Claude 모델은 temperature를 바꿀 수 없어서, 안정성은 같은 입력을 여러 번 돌려 확인합니다.
"""

import json
import os

import anthropic

from app.llm.finder_prompt import OUTPUT_SCHEMA, PROMPT_VERSION, SYSTEM, to_backend, user_message


class ClaudeFinder:
    prompt_version = PROMPT_VERSION  # 부르다 실패했을 때도 호출 기록에 남기려고 둡니다

    def __init__(
        self,
        model: str | None = None,
        effort: str | None = None,
        thinking: bool | None = None,
        api_key: str | None = None,  # None이면 SDK가 ANTHROPIC_API_KEY 환경 변수에서 읽습니다
    ):
        self.model = model or os.environ.get("LLM_MODEL", "claude-haiku-5-5")
        self.effort = effort or os.environ.get("LLM_EFFORT", "low")  # low | medium | high
        # 생각(thinking) 켜기/끄기. 끄면 빠르지만 정확도가 떨어질 수 있음. Haiku 5.5는 effort high 이하에서만 끌 수 있음
        self.thinking = thinking if thinking is not None else os.environ.get("LLM_THINKING", "on") != "off"
        # 다시 시도는 백엔드(call_finder)가 하므로 SDK는 다시 시도하지 않게 둡니다. 응답 시간도 정확히 잴 수 있습니다.
        self.client = anthropic.AsyncAnthropic(api_key=api_key, max_retries=0)

    async def __call__(self, request: dict) -> dict:
        extra = {} if self.thinking else {"thinking": {"type": "disabled"}}
        response = await self.client.messages.create(
            **extra,
            model=self.model,
            max_tokens=4000,
            system=SYSTEM,
            messages=[{"role": "user", "content": user_message(request)}],
            output_config={"effort": self.effort, "format": {"type": "json_schema", "schema": OUTPUT_SCHEMA}},
        )
        if response.stop_reason == "refusal":
            raise RuntimeError("모델이 답을 거절했습니다.")
        if response.stop_reason == "max_tokens":
            raise RuntimeError("답이 너무 길어 잘렸습니다.")
        text = next(b.text for b in response.content if b.type == "text")
        return {
            "relations": to_backend(json.loads(text)),
            "model": self.model if self.thinking else f"{self.model} (thinking off)",
            "prompt_version": PROMPT_VERSION,
            "usage": {"input_tokens": response.usage.input_tokens, "output_tokens": response.usage.output_tokens},
        }
