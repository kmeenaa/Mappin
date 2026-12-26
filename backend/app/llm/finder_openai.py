"""찾는 LLM - OpenAI 방식 주소로 부르는 find_evidence. GPT와, vLLM으로 띄운 카나나가 같은 코드를 씁니다.

    finder = OpenAIFinder(model="gpt-5.4-mini")                                        # GPT
    finder = OpenAIFinder(model="kakaocorp/kanana-...", base_url="https://.../v1",     # vLLM 카나나
                          reasoning_effort=None)

인증: GPT는 OPENAI_API_KEY, vLLM은 LLM_API_KEY(없으면 아무 값). 키는 코드와 저장소에 넣지 않습니다.
프롬프트와 출력 모양은 Claude 후보와 똑같은 app/llm/finder_prompt.py를 씁니다 (실험 규칙: 모델만 바꾸기).
"""

import json
import os

import openai

from app.llm.finder_prompt import OUTPUT_SCHEMA, PROMPT_VERSION, SYSTEM, to_backend, user_message


class OpenAIFinder:
    def __init__(
        self,
        model: str | None = None,
        base_url: str | None = None,
        reasoning_effort: str | None = "low",  # GPT 추론 모델용. vLLM 카나나처럼 지원하지 않는 곳은 None
    ):
        self.model = model or os.environ.get("LLM_MODEL", "gpt-5.4-mini")
        self.reasoning_effort = reasoning_effort
        base_url = base_url or os.environ.get("LLM_BASE_URL") or None
        api_key = os.environ.get("LLM_API_KEY") if base_url else os.environ.get("OPENAI_API_KEY")
        # 다시 시도는 백엔드(call_finder)가 하므로 SDK는 다시 시도하지 않게 둡니다.
        self.client = openai.AsyncOpenAI(base_url=base_url, api_key=api_key or "unused", max_retries=0)

    async def __call__(self, request: dict) -> dict:
        extra = {"reasoning_effort": self.reasoning_effort} if self.reasoning_effort else {}
        response = await self.client.chat.completions.create(
            model=self.model,
            messages=[{"role": "system", "content": SYSTEM}, {"role": "user", "content": user_message(request)}],
            response_format={
                "type": "json_schema",
                "json_schema": {"name": "find_evidence", "schema": OUTPUT_SCHEMA, "strict": True},
            },
            **extra,
        )
        choice = response.choices[0]
        if choice.finish_reason == "length":
            raise RuntimeError("답이 너무 길어 잘렸습니다.")
        if getattr(choice.message, "refusal", None):
            raise RuntimeError("모델이 답을 거절했습니다.")
        usage = response.usage
        return {
            "relations": to_backend(json.loads(choice.message.content)),
            "model": self.model,
            "prompt_version": PROMPT_VERSION,
            "usage": {"input_tokens": usage.prompt_tokens, "output_tokens": usage.completion_tokens} if usage else None,
        }
