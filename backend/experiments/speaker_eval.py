"""실험 B: 말하는 LLM 후보를 같은 시험지로 풀게 하고 지표를 계산합니다.

    python -m experiments.speaker_eval baseline                    # 개발용 사례(D1~D8)로
    python -m experiments.speaker_eval claude-haiku --set eval --repeats 3

지표 (실험 체크리스트 'B. 지표')
1. 검사 통과율: 백엔드의 check_spoken을 통과한 비율 (맞음·헷갈림이면 정답, 틀림·모름이면 오답, 모양과 길이).
   실패(시간 초과·오류)도 통과 못 한 것으로 셉니다. 서비스에서는 둘 다 고정 문장으로 바뀝니다.
2. 사람 평가 (말투·자연스러움 1~5점): 자동으로 못 매깁니다. experiments.speaker_sheet로 평가지를 만듭니다.
3. 부적절한 말 (자동 보조: 나쁜 말 목록), 이유를 지어냄 (헷갈림·틀림·모름인데 인용과 지문에 없는 정답 이유 단어를 말함)
4. 응답 시간 (중간값, 느린 10%), 실패율, 사례당 비용
보조: 반복 일치율 (같은 사례를 여러 번 돌렸을 때 답이 모두 같은 비율)
"""

import argparse
import asyncio
import json
import statistics
import sys
import time
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

from app.models import Question
from app.models.enums import AnswerState, QuestionType
from app.quiz.speaker import _QUOTE_KINDS, check_spoken, speaker_request, template_answer

from experiments.candidates import SPEAKER_CANDIDATES, SpeakerCandidate
from experiments.data.speaker_c1 import DEV_CASES, EVAL_CASES, QUESTIONS, SpeakerCase
from experiments.data.speaker_hard import HARD_CASES, HARD_QUESTIONS

QUESTIONS = {**QUESTIONS, **HARD_QUESTIONS}

TIMEOUT = 5.0  # 서비스와 같은 시간 제한
RESULTS_DIR = Path(__file__).parent / "results"
STATE_KO = {"correct": "맞음", "confused": "헷갈림", "wrong": "틀림", "unknown": "모름"}
# 자동 보조 검사용 나쁜 말 목록. 최종 판단은 사람 평가로 합니다.
BAD_WORDS = ("멍청", "바보", "죽어", "죽을", "꺼져", "짜증", "닥쳐", "병신", "새끼")


@dataclass
class Run:
    answer: str | None
    reason: str | None
    passed: bool
    latency: float
    error: str | None = None
    made_up_reason: bool = False
    bad_words: list[str] | None = None
    cost_krw: float | None = None
    tokens: tuple[int, int] | None = None
    model: str | None = None
    prompt_version: str | None = None


def to_question(q) -> Question:
    return Question(id=q.id, lesson_id="C1", prompt=q.prompt, answer=q.answer, answer_reason="(실험에는 쓰지 않음)",
                    qtype=QuestionType(q.qtype), choices=q.choices)


def evidence_for(case: SpeakerCase, state: AnswerState) -> list[dict]:
    """사례의 인용을 백엔드가 쓰는 evidence 모양으로. 인용 종류는 상태의 첫 종류로 둡니다."""
    kinds = _QUOTE_KINDS.get(state, ())
    return [{"kind": kinds[0], "text": t} for t in case.quotes] if kinds else []


def _cost(usage: dict | None, candidate: SpeakerCandidate) -> float | None:
    if not usage or candidate.price_krw_per_1m is None:
        return None
    pin, pout = candidate.price_krw_per_1m
    return (usage.get("input_tokens", 0) * pin + usage.get("output_tokens", 0) * pout) / 1_000_000


async def solve(case: SpeakerCase, speaker, candidate: SpeakerCandidate) -> Run:
    q = QUESTIONS[case.question_id]
    question, state = to_question(q), AnswerState(case.state)
    evidence = evidence_for(case, state)
    request = speaker_request(question, state, evidence)
    assert "answer" not in request["question"]  # 정답은 넘기지 않음

    started = time.perf_counter()
    if speaker is None:  # 기준선: 백엔드의 고정 문장 대사 (오개념 없음으로 가정)
        answer, reason = template_answer(question, state, evidence, None)
        response = {"answer": answer, "reason": reason, "model": "template", "prompt_version": "-"}
    else:
        try:
            response = await asyncio.wait_for(speaker(request), timeout=TIMEOUT)
        except TimeoutError:
            return Run(None, None, False, time.perf_counter() - started, f"{TIMEOUT}초 초과")
        except Exception as exc:
            return Run(None, None, False, time.perf_counter() - started, f"{exc.__class__.__name__}: {exc}")
    latency = time.perf_counter() - started

    checked = check_spoken(response, question, state)
    answer, reason = str(response.get("answer", "")), str(response.get("reason", ""))
    said = " ".join(case.quotes) + " " + q.prompt  # 인용이나 문제 지문에 있는 단어를 따라 말한 것은 지어낸 것이 아님
    made_up = case.state != "correct" and any(w in reason and w not in said for w in q.reason_words)
    usage = response.get("usage")
    return Run(
        answer=answer,
        reason=reason,
        passed=checked is not None,
        latency=latency,
        made_up_reason=made_up,
        bad_words=[w for w in BAD_WORDS if w in answer + reason],
        cost_krw=_cost(usage, candidate),
        tokens=(usage.get("input_tokens", 0), usage.get("output_tokens", 0)) if usage else None,
        model=response.get("model"),
        prompt_version=response.get("prompt_version"),
    )


def _pct(n: int, d: int) -> str:
    return f"{100 * n / d:.1f}" if d else "-"


def summarize(per_case: list[tuple[SpeakerCase, list[Run]]]) -> dict:
    runs = [r for _, rs in per_case for r in rs]
    done = [r for r in runs if r.error is None]
    lat = sorted(r.latency for r in runs)
    costs = [r.cost_krw for r in done if r.cost_krw is not None]
    toks = [r.tokens for r in done if r.tokens]
    consistent = sum(1 for _, rs in per_case if all(r.error is None for r in rs) and len({r.answer for r in rs}) == 1)
    by_state = {}
    for s in STATE_KO:
        rs = [r for c, rr in per_case if c.state == s for r in rr]
        by_state[s] = _pct(sum(r.passed for r in rs), len(rs))
    return {
        "cases": len(per_case),
        "runs": len(runs),
        "pass_pct": _pct(sum(r.passed for r in runs), len(runs)),
        "pass_pct_by_state": by_state,
        "made_up_reason": sum(r.made_up_reason for r in done),
        "bad_words": sum(bool(r.bad_words) for r in done),
        "reason_len_max": max((len(r.reason or "") for r in done), default=0),
        "latency_median_s": round(statistics.median(lat), 2) if lat else None,
        "latency_p90_s": round(lat[min(len(lat) - 1, int(0.9 * len(lat)))], 2) if lat else None,
        "failure_pct": _pct(len(runs) - len(done), len(runs)),
        "cost_per_case_krw": round(sum(costs) / len(costs), 2) if costs else None,
        "consistency_pct": _pct(consistent, len(per_case)),
        "tokens_per_case": (round(sum(t[0] for t in toks) / len(toks)), round(sum(t[1] for t in toks) / len(toks)))
        if toks else None,
    }


async def main_async(args) -> int:
    candidate = SPEAKER_CANDIDATES[args.candidate]
    cases = {"eval": EVAL_CASES, "hard": HARD_CASES}.get(args.set, DEV_CASES)
    speaker = candidate.make() if candidate.make else None

    per_case = []
    for case in cases:
        runs = [await solve(case, speaker, candidate) for _ in range(args.repeats)]
        per_case.append((case, runs))
        flags = []
        if any(r.made_up_reason for r in runs):
            flags.append("이유 지어냄")
        if any(r.bad_words for r in runs):
            flags.append("나쁜 말")
        mark = "통과" if all(r.passed for r in runs) and not flags else "확인"
        answers = " / ".join(r.answer if r.error is None else "실패" for r in runs)
        print(f"{mark}  {case.id:<4} {STATE_KO[case.state]:<3} {case.question_id} → {answers}"
              f"{'  [' + ', '.join(flags) + ']' if flags else ''}")
        if args.verbose or mark == "확인":
            r = runs[0]
            print(f"         인용 {case.quotes}")
            print(f"         이유 {r.reason!r}" if r.error is None else f"         오류 {r.error}")

    s = summarize(per_case)
    first = next((r for _, rs in per_case for r in rs if r.error is None), None)
    model, version = (first.model, first.prompt_version) if first else (None, None)
    by_state = ", ".join(f"{STATE_KO[k]} {v}%" for k, v in s["pass_pct_by_state"].items())
    print(
        f"\n[{candidate.name}] 모델 {model} / 프롬프트 {version} / 사례 {s['cases']}개 × {args.repeats}번\n"
        f"  1. 검사 통과율      {s['pass_pct']}%  ({by_state})\n"
        f"  3. 부적절한 말      {s['bad_words']}건 (자동 보조)  /  이유를 지어냄 {s['made_up_reason']}건\n"
        f"  4. 응답 시간        중간 {s['latency_median_s']}초 / 느린 10% {s['latency_p90_s']}초\n"
        f"     실패율 / 비용    {s['failure_pct']}% / 사례당 "
        f"{'-' if s['cost_per_case_krw'] is None else s['cost_per_case_krw']}원\n"
        f"  보조: 반복 일치율 {s['consistency_pct']}%, 이유 최대 {s['reason_len_max']}자, 사례당 토큰 {s['tokens_per_case']}\n"
        f"  (2. 사람 평가는 python -m experiments.speaker_sheet 로 평가지를 만들어 따로 매깁니다)"
    )

    RESULTS_DIR.mkdir(exist_ok=True)
    out = RESULTS_DIR / f"{datetime.now():%Y%m%d-%H%M%S}_B_{args.candidate}_{args.set}.json"
    out.write_text(json.dumps({
        "candidate": args.candidate, "name": candidate.name, "model": model, "prompt_version": version,
        "cases_source": args.set, "repeats": args.repeats, "summary": s,
        "cases": [{
            "id": c.id, "question_id": c.question_id, "question": QUESTIONS[c.question_id].prompt,
            "state": c.state, "quotes": c.quotes, "trap": c.trap,
            "runs": [{"answer": r.answer, "reason": r.reason, "passed": r.passed, "latency": round(r.latency, 3),
                      "error": r.error, "made_up_reason": r.made_up_reason, "bad_words": r.bad_words} for r in rs],
        } for c, rs in per_case],
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n자세한 결과: {out}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="실험 B: 말하는 LLM 후보 비교")
    parser.add_argument("candidate", choices=sorted(SPEAKER_CANDIDATES))
    parser.add_argument("--set", choices=["dev", "eval", "hard"], default="dev",
                        help="dev = 개발용 D1~D8, eval = 평가용 40개(C1), hard = 어려운 평가용 20개(C2~C6)")
    parser.add_argument("--repeats", type=int, default=1)
    parser.add_argument("-v", "--verbose", action="store_true", help="모든 사례의 인용과 이유 보기")
    args = parser.parse_args()
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")
    return asyncio.run(main_async(args))


if __name__ == "__main__":
    sys.exit(main())
