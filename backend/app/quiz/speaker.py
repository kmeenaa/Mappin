"""AI 학생의 답과 이유 만들기 (말하는 LLM, speak_answer).

ML의 함수는 이 모양만 지키면 그대로 바꿔 끼울 수 있습니다 (약속 문서 'LLM 함수 입출력'):

    async def speak_answer(request: dict) -> dict

    request = {"question": {"prompt", "qtype", "choices"},
               "state": "correct" | "confused" | "wrong" | "unknown",
               "quotes": ["아이의 말 인용", ...]}
    return  = {"answer": "...", "reason": "...", "model": "...", "prompt_version": "..."}

말하는 LLM에는 정답과 정답 이유를 절대 넘기지 않습니다. 그래서 답이 상태와 맞는지는 백엔드가 확인하고,
맞지 않거나 LLM이 실패하면 '고정 문장에 아이의 말을 끼워 넣은 대사'(template_answer)로 대신합니다.
ML 함수가 오기 전까지는 처음부터 이 대사를 씁니다.
잊음은 LLM을 부르지 않고 시트 5 흔한 오개념의 답과 이유를 그대로 씁니다.
"""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass

from app.judging.finder import FinderCall, call_finder
from app.judging.quotes import normalize
from app.models import Misconception, Question
from app.models.enums import AnswerState, QuestionType

Speaker = Callable[[dict], Awaitable[dict]]

DONT_KNOW = "모르겠어요"
MAX_LEN = 300

# 상태마다 대사에 넣을 아이의 말 종류
_QUOTE_KINDS = {
    AnswerState.CORRECT: ("reason", "relation"),
    AnswerState.CONFUSED: ("relation",),
    AnswerState.WRONG: ("wrong",),
    AnswerState.UNKNOWN: (),
}


@dataclass
class Spoken:
    answer: str
    reason: str
    used_fallback: bool  # 고정 문장 대사를 썼는지
    request: dict | None = None  # 말하는 LLM을 불렀을 때만
    call: FinderCall | None = None


def same_answer(a: str | None, b: str | None) -> bool:
    """띄어쓰기·문장부호·대소문자를 무시하고 비교합니다. 엑셀이 1을 1.0으로 바꾼 경우도 같게 봅니다."""
    if a is None or b is None:
        return False
    na, nb = normalize(a).lower(), normalize(b).lower()
    if na == nb:
        return True
    try:
        return float(a) == float(b)
    except ValueError:
        return False


def quotes_for(state: AnswerState, evidence: list[dict]) -> list[str]:
    kinds = _QUOTE_KINDS.get(state, ())
    out: list[str] = []
    for kind in kinds:
        for e in evidence:
            if e.get("kind") == kind and e.get("text") and e["text"] not in out:
                out.append(e["text"])
    return out


def wrong_answer(question: Question, misconception: Misconception | None) -> str:
    """틀린 답: 흔한 오개념이 있으면 그 답, 없으면 정답이 아닌 아무 답."""
    if misconception is not None:
        return misconception.wrong_answer
    if question.qtype == QuestionType.OX:
        return "X" if same_answer(question.answer, "O") else "O"
    if question.qtype == QuestionType.MULTIPLE_CHOICE and question.choices:
        for key in question.choices:
            if not same_answer(key, question.answer):
                return str(key)
    return DONT_KNOW


def template_answer(
    question: Question, state: AnswerState, evidence: list[dict], misconception: Misconception | None
) -> tuple[str, str]:
    """고정 문장에 아이의 말을 끼워 넣은 AI 학생의 답과 이유."""
    quotes = quotes_for(state, evidence)
    said = ", ".join(f"“{q}”" for q in quotes[:2])

    if state == AnswerState.FORGOTTEN and misconception is not None:
        return misconception.wrong_answer, misconception.wrong_reason
    if state == AnswerState.CORRECT:
        return question.answer, (f"선생님이 {said}라고 알려 줬어요." if said else "선생님한테 배웠어요.")
    if state == AnswerState.CONFUSED:
        head = f"선생님이 {said}라고 했어요. " if said else ""
        return question.answer, head + "그런데 왜 그런지는 잘 모르겠어요."
    if state == AnswerState.WRONG:
        reason = f"선생님이 {said}라고 알려 줬어요." if said else (
            misconception.wrong_reason if misconception else "그렇게 배운 것 같아요."
        )
        return wrong_answer(question, misconception), reason
    # 모름 (잊음인데 오개념이 없을 때도 여기로)
    return DONT_KNOW, "이건 아직 안 배운 것 같아요."


def speaker_request(question: Question, state: AnswerState, evidence: list[dict]) -> dict:
    return {
        "question": {"prompt": question.prompt, "qtype": question.qtype.value, "choices": question.choices},
        "state": state.value,
        "quotes": quotes_for(state, evidence),
    }


def check_spoken(response: dict, question: Question, state: AnswerState) -> tuple[str, str] | None:
    """말하는 LLM의 대사가 상태와 맞는지 확인합니다. 맞지 않으면 None (고정 문장으로 대신)."""
    answer, reason = response.get("answer"), response.get("reason")
    if not (isinstance(answer, str) and isinstance(reason, str)):
        return None
    answer, reason = answer.strip(), reason.strip()
    if not answer or not reason or len(answer) > MAX_LEN or len(reason) > MAX_LEN:
        return None
    knows = state in (AnswerState.CORRECT, AnswerState.CONFUSED)
    if same_answer(answer, question.answer) != knows:
        return None
    if knows or state == AnswerState.WRONG:
        if question.qtype == QuestionType.MULTIPLE_CHOICE and question.choices:
            if not any(same_answer(answer, key) for key in question.choices):
                return None
        if question.qtype == QuestionType.OX and answer.upper() not in ("O", "X"):
            return None
    return answer, reason


async def speak(
    question: Question,
    state: AnswerState,
    evidence: list[dict],
    misconception: Misconception | None,
    speaker: Speaker | None,
    *,
    timeout: float = 5.0,
) -> Spoken:
    """AI 학생의 답과 이유. 잊음이거나 말하는 LLM이 없으면 고정 문장 대사를 씁니다."""
    if speaker is None or state == AnswerState.FORGOTTEN:
        return Spoken(*template_answer(question, state, evidence, misconception), used_fallback=True)

    request = speaker_request(question, state, evidence)
    call = await call_finder(speaker, request, timeout=timeout, retries=1)
    checked = check_spoken(call.response, question, state) if call.response is not None else None
    if checked is None:
        answer, reason = template_answer(question, state, evidence, misconception)
        return Spoken(answer, reason, used_fallback=True, request=request, call=call)
    return Spoken(*checked, used_fallback=False, request=request, call=call)
