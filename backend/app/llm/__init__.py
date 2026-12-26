"""ML이 만드는 LLM 함수 두 개 (약속 문서 'LLM 함수 입출력').

    from app.llm import find_evidence, speak_answer

    result = await find_evidence(request)   # 찾는 LLM: 아이의 말에서 근거 인용 (8초 목표)
    result = await speak_answer(request)    # 말하는 LLM: AI 학생의 답과 이유 (5초 목표)

모델은 실험 A·B 결과로 둘 다 Claude Haiku 5.5로 정했습니다.
(최종 프롬프트 finder-v6·speaker-v5 기준. 찾는 LLM: C1 평가용 정확도 98.6%, 어려운 사례 95.4~96.6%,
 틀림/모름→맞음 0건, 문항당 약 0.9원. 말하는 LLM: 검사 통과 C1 99.2%, 어려운 사례 98.6%, 약 0.57원)

- 인증: ANTHROPIC_API_KEY 환경 변수. 키는 코드와 저장소에 넣지 않습니다.
- 바꾸고 싶을 때: LLM_MODEL(기본 claude-haiku-5-5), LLM_EFFORT(기본 low) 환경 변수.
- 실패(거절, 잘림, 네트워크 오류)하면 예외를 던집니다. 다시 시도와 고정 문장 대체는 백엔드가 합니다.
  그래서 SDK 자체의 다시 시도는 꺼 두었습니다.
- 출력에는 약속한 키 외에 usage(입력·출력 토큰 수)가 더 들어 있습니다. 호출 기록에 쓰거나 무시하면 됩니다.

모델과 상관없는 부분(프롬프트, 출력 모양)은 *_prompt.py에, 모델을 부르는 부분은 *_claude.py에 둡니다.
"""

from app.llm.finder_claude import ClaudeFinder
from app.llm.speaker_claude import ClaudeSpeaker

__all__ = ["find_evidence", "speak_answer"]

_finder: ClaudeFinder | None = None
_speaker: ClaudeSpeaker | None = None


async def find_evidence(request: dict) -> dict:
    """찾는 LLM. request = {question, relations, statements} → {relations, model, prompt_version}."""
    global _finder
    if _finder is None:  # 처음 부를 때 만듭니다 (import만으로는 API 키가 필요 없게)
        _finder = ClaudeFinder()
    return await _finder(request)


async def speak_answer(request: dict) -> dict:
    """말하는 LLM. request = {question, state, quotes} → {answer, reason, model, prompt_version}."""
    global _speaker
    if _speaker is None:
        _speaker = ClaudeSpeaker()
    return await _speaker(request)
