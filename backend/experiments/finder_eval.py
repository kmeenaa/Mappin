"""실험 A: 찾는 LLM 후보를 같은 시험지로 풀게 하고 지표를 계산합니다.

    python -m experiments.finder_eval baseline                 # 개발용 사례(V1~V9)로
    python -m experiments.finder_eval baseline --repeats 3
    python -m experiments.finder_eval baseline --xlsx 평가용.xlsx  # 시트 7 형식 엑셀로

지표 (실험 체크리스트 'A. 지표'와 같은 순서)
1. 상태 정확도: 기대 상태와 같게 나온 비율 (모든 반복을 합쳐서)
2. 가장 나쁜 오류: 기대가 틀림·모름인데 맞음으로 나온 횟수
3. 인용 통과율: 후보가 낸 인용 중 아이의 말에 실제로 있었던 비율
4. 응답 시간: 중간값과 가장 느린 10% (p90)
5. 실패율(시간 초과·오류)과 사례당 비용
6. 반복 일치율: 같은 사례를 여러 번 돌렸을 때 모두 같은 상태가 나온 비율

결과는 experiments/results/에 JSON으로 저장합니다. 틀린 사례를 종류별로 묶어 볼 때 씁니다.
"""

import argparse
import asyncio
import json
import statistics
import sys
import time
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

from app.judging.cases import KOREAN, STATE_NAMES, Case, LessonContent, case_statements, read_cases
from app.judging.rules import evaluate, strictest
from app.models.enums import JudgementState

from experiments.candidates import CANDIDATES, Candidate

TIMEOUT = 8.0  # 서비스와 같은 시간 제한
RESULTS_DIR = Path(__file__).parent / "results"
BAD_EXPECTED = {JudgementState.WRONG, JudgementState.UNKNOWN}
KNOWS = {JudgementState.CORRECT, JudgementState.CONFUSED}  # AI 학생이 정답을 말하는 상태


@dataclass
class Run:
    """사례 하나를 한 번 푼 결과"""

    got: JudgementState | None  # 실패하면 None
    latency: float
    error: str | None = None
    quotes_given: int = 0
    quotes_rejected: int = 0
    cost_krw: float | None = None
    tokens: tuple[int, int] | None = None  # (입력, 출력)
    relations: list[dict] = field(default_factory=list)  # 관계마다 판정과 인용 (틀린 사례 분석용)
    raw: dict | None = None


def load_cases(case_set: str, xlsx: str | None) -> tuple[list[Case], LessonContent, dict[str, str]]:
    """(사례, 콘텐츠, 문항 지문). dev = 개발용 V1~V9 + N1~N5, eval = 평가용 초안, xlsx = 시트 7 형식 엑셀."""
    if xlsx is None and case_set == "hard":
        from experiments.data.eval_hard import HARD_CASES

        return _hard_cases(HARD_CASES)
    if xlsx is None and case_set == "para2":
        from experiments.data.paraphrase_c2 import PARAPHRASE_C2_CASES

        return _hard_cases(PARAPHRASE_C2_CASES)
    if xlsx is None and case_set == "para3":
        from experiments.data.paraphrase_c3_c8 import PARAPHRASE_C3_C8_CASES

        return _hard_cases(PARAPHRASE_C3_C8_CASES)
    if xlsx is None and case_set == "devsym":
        from experiments.data.dev_symbol import DEV_SYMBOL_CASES

        return _hard_cases(DEV_SYMBOL_CASES)
    if xlsx is None:
        from tests.judging_data import C1, SHEET7_CASES

        if case_set == "para":
            from experiments.data.paraphrase_c1 import PARAPHRASE_CASES

            return PARAPHRASE_CASES, C1, {}
        if case_set == "eval":
            from experiments.data.eval_c1 import EVAL_CASES

            return EVAL_CASES, C1, {}
        from experiments.data.dev_negation import DEV_NEGATION_CASES

        return SHEET7_CASES + DEV_NEGATION_CASES, C1, {}
    from app.content_import.reader import read_workbook
    from app.content_import.validate import validate

    result = validate(read_workbook(xlsx))
    if result.errors:
        raise SystemExit("시트 1~6에 오류가 있습니다. 먼저 app.content_import --dry-run으로 고쳐 주세요.")
    prompts = {q["id"]: q.get("prompt") or "" for q in result.bundle.questions}
    return read_cases(xlsx), LessonContent.from_bundle(result.bundle), prompts


def _statements(case: Case, by_id: dict):
    """사례의 판서·설명 → statements. 시트 7 형식은 양쪽 화살표를 못 읽어서, "A <-말-> B"가 있으면 여기서 판서를 만듭니다."""
    if "<-" not in case.lines:
        return case_statements(case, by_id)
    import re
    from datetime import datetime, timedelta, timezone

    from app.judging.statements import board_statements, explanation_statement, in_order

    t0 = datetime(2026, 1, 1, tzinfo=timezone.utc)
    board: dict = {"cards": [], "boxes": [], "lines": []}
    ids: dict[str, str] = {}

    def card(name: str) -> str:
        if name not in ids:
            ids[name] = f"card-{len(ids) + 1}"
            board["cards"].append({"id": ids[name], "text": name, "memo": None, "x": 0, "y": 0})
        return ids[name]

    for i, part in enumerate(p for p in case.lines.split(",") if p.strip()):
        m = re.match(r"^\s*(.+?)\s*(<-|-)(?:(.*?)-)?>\s*(.+?)\s*$", part)
        if not m:
            raise ValueError(f"판서의 선을 읽을 수 없습니다: {part!r}")
        a, start, label, b = m.groups()
        board["lines"].append({"id": f"line-{i + 1}", "from": card(a), "to": card(b), "label": label or None,
                               "direction": "both" if start == "<-" else "forward"})
    statements = board_statements([(board, t0)])
    if case.explanation:
        statements.append(explanation_statement(1, case.explanation, t0 + timedelta(minutes=1)))
    return in_order(statements)


def _hard_cases(cases: list[Case]) -> tuple[list[Case], LessonContent, dict[str, str]]:
    """C2~C8 소재 사례 (hard, para2, para3, devsym). 문항과 정답 관계는 콘텐츠 엑셀에서 읽습니다."""
    from app.content_import.reader import read_workbook
    from app.content_import.validate import validate
    from experiments.sft.content import default_xlsx

    result = validate(read_workbook(default_xlsx()))
    if result.errors:
        raise SystemExit("콘텐츠 엑셀에 오류가 있습니다. 먼저 app.content_import --dry-run으로 고쳐 주세요.")
    content = LessonContent.from_bundle(result.bundle)
    for qid, items in content.relations_by_question.items():  # 카드 메모(R52, R55)는 관계가 아님
        content.relations_by_question[qid] = [r for r in items if "메모" not in r.relation]
    prompts = {q["id"]: q.get("prompt") or "" for q in result.bundle.questions}
    return cases, content, prompts


def _cost(response: dict, candidate: Candidate) -> float | None:
    usage = response.get("usage") if isinstance(response, dict) else None
    if not usage or candidate.price_krw_per_1m is None:
        return None
    price_in, price_out = candidate.price_krw_per_1m
    return (usage.get("input_tokens", 0) * price_in + usage.get("output_tokens", 0) * price_out) / 1_000_000


async def solve(case: Case, by_id: dict, content: LessonContent, prompts: dict, finder, candidate, calls: int = 1) -> Run:
    relations = content.relations_by_question[case.question_id]
    statements = _statements(case, by_id)
    request = {
        "question": {"id": case.question_id, "prompt": prompts.get(case.question_id, "")},
        "relations": [r.as_finder_input() for r in relations],
        "statements": [{"id": s.id, "source": s.source, "text": s.text} for s in statements],
    }
    started = time.perf_counter()

    async def once():
        try:
            return await asyncio.wait_for(finder(request), timeout=TIMEOUT), None
        except TimeoutError:
            return None, f"{TIMEOUT}초 초과"
        except Exception as exc:  # 후보 함수 안의 어떤 오류든 실패 1건으로 셈
            return None, f"{exc.__class__.__name__}: {exc}"

    # 서비스처럼 calls번 동시에 부르고 가장 엄격한 판정을 씀 (app.judging.rules.strictest)
    answers = await asyncio.gather(*(once() for _ in range(calls)))
    latency = time.perf_counter() - started
    evaluations = [
        evaluate(r, relations, statements, content.keyword_terms) if r is not None else None for r, _ in answers
    ]
    chosen = strictest(evaluations)
    if chosen is None:
        return Run(None, latency, answers[-1][1])
    response, evaluation = answers[chosen][0], evaluations[chosen]
    extra_cost = sum(_cost(r, candidate) or 0 for i, (r, _) in enumerate(answers) if r is not None and i != chosen)
    given = sum(
        1
        for item in (response.get("relations") or [])
        if isinstance(item, dict)
        for kind in ("relation", "reason", "wrong")
        if item.get(f"{kind}_quote") is not None
    )
    rejected = sum(1 for r in evaluation.relations for k in r.rejected if not k.startswith("relation:"))
    return Run(
        got=evaluation.state,
        latency=latency,
        quotes_given=given,
        quotes_rejected=rejected,
        cost_krw=None if _cost(response, candidate) is None else _cost(response, candidate) + extra_cost,
        tokens=(lambda u: (u.get("input_tokens", 0), u.get("output_tokens", 0)) if isinstance(u, dict) else None)(
            response.get("usage") if isinstance(response, dict) else None
        ),
        relations=[
            {
                "id": r.relation_id,
                "status": r.status.value,
                "relation": r.relation_quote.text if r.relation_quote else None,
                "reason": r.reason_quote.text if r.reason_quote else None,
                "wrong": r.wrong_quote.text if r.wrong_quote else None,
                "rejected": r.rejected,
            }
            for r in evaluation.relations
        ],
        raw=response,
    )


def _pct(n: int, d: int) -> str:
    return f"{100 * n / d:.1f}" if d else "-"


def summarize(per_case: list[tuple[Case, JudgementState, list[Run]]]) -> dict:
    runs = [(expected, run) for _, expected, runs in per_case for run in runs]
    done = [(e, r) for e, r in runs if r.got is not None]
    latencies = sorted(r.latency for _, r in runs)
    given = sum(r.quotes_given for _, r in done)
    rejected = sum(r.quotes_rejected for _, r in done)
    costs = [r.cost_krw for _, r in done if r.cost_krw is not None]
    # 실패가 섞인 사례는 일치로 세지 않습니다
    toks = [r.tokens for _, r in done if r.tokens]
    consistent = sum(1 for _, _, rs in per_case if len({r.got for r in rs}) == 1 and rs[0].got is not None)
    p90 = latencies[min(len(latencies) - 1, int(0.9 * len(latencies)))] if latencies else None
    return {
        "cases": len(per_case),
        "runs": len(runs),
        "accuracy_pct": _pct(sum(e == r.got for e, r in runs), len(runs)),
        "worst_errors": sum(1 for e, r in runs if e in BAD_EXPECTED and r.got == JudgementState.CORRECT),
        # 보조 지표: 헷갈림도 AI 학생이 정답을 말하므로(app/quiz/speaker.py), 틀림·모름이 맞음·헷갈림이 된 경우를 모두 셈
        "answer_leaks": sum(1 for e, r in runs if e in BAD_EXPECTED and r.got in KNOWS),
        "quote_pass_pct": _pct(given - rejected, given),
        "latency_median_s": round(statistics.median(latencies), 2) if latencies else None,
        "latency_p90_s": round(p90, 2) if p90 is not None else None,
        "failure_pct": _pct(len(runs) - len(done), len(runs)),
        "cost_per_case_krw": round(sum(costs) / len(costs), 2) if costs else None,
        "consistency_pct": _pct(consistent, len(per_case)),
        "tokens_per_case": (round(sum(t[0] for t in toks) / len(toks)), round(sum(t[1] for t in toks) / len(toks)))
        if toks else None,
    }


async def main_async(args) -> int:
    candidate = CANDIDATES[args.candidate]
    cases, content, prompts = load_cases(args.set, args.xlsx)
    if args.no_examples:  # finder-v6까지처럼 '선 위의 말 예시'를 보내지 않음 (비교용)
        from dataclasses import replace

        for qid, items in content.relations_by_question.items():
            content.relations_by_question[qid] = [replace(r, examples="") for r in items]
    by_id = {c.id: c for c in cases}
    finder = candidate.make(content)

    per_case = []
    for case in cases:
        expected = STATE_NAMES.get(case.expected.strip())
        if expected is None or case.question_id not in content.relations_by_question:
            print(f"  -   {case.id} 건너뜀 (기대 상태 '{case.expected}' 또는 문항 없음)")
            continue
        runs = [await solve(case, by_id, content, prompts, finder, candidate, args.calls) for _ in range(args.repeats)]
        per_case.append((case, expected, runs))
        got = " / ".join(KOREAN[r.got] if r.got else "실패" for r in runs)
        mark = "통과" if all(r.got == expected for r in runs) else "다름"
        print(f"{mark}  {case.id:<5} 기대 {KOREAN[expected]:<3} → 결과 {got}   ({case.trap or case.method})")
        if mark == "다름" and args.verbose:
            for rel in runs[0].relations:
                print(f"         {rel['id']} {rel['status']:<9} 관계={rel['relation']!r} 이유={rel['reason']!r} 틀림={rel['wrong']!r} 버림={rel['rejected']}")
            if runs[0].error:
                print(f"         오류: {runs[0].error}")

    summary = summarize(per_case)
    model = next((r.raw.get("model") for _, _, rs in per_case for r in rs if r.raw), None)
    version = next((r.raw.get("prompt_version") for _, _, rs in per_case for r in rs if r.raw), None)
    print(
        f"\n[{candidate.name}] 모델 {model} / 프롬프트 {version} / 사례 {summary['cases']}개 × {args.repeats}번\n"
        f"  1. 상태 정확도      {summary['accuracy_pct']}%\n"
        f"  2. 틀림·모름→맞음   {summary['worst_errors']}건"
        f"  (보조: →맞음·헷갈림, 즉 정답을 말해 버림 {summary['answer_leaks']}건)\n"
        f"  3. 인용 통과율      {summary['quote_pass_pct']}%\n"
        f"  4. 응답 시간        중간 {summary['latency_median_s']}초 / 느린 10% {summary['latency_p90_s']}초\n"
        f"  5. 실패율 / 비용    {summary['failure_pct']}% / 사례당 "
        f"{'-' if summary['cost_per_case_krw'] is None else summary['cost_per_case_krw']}원\n"
        f"  6. 반복 일치율      {summary['consistency_pct']}%\n"
        f"  (사례당 토큰: 입력/출력 {summary['tokens_per_case']})"
    )

    RESULTS_DIR.mkdir(exist_ok=True)
    out = RESULTS_DIR / f"{datetime.now():%Y%m%d-%H%M%S}_A_{args.candidate}_{'xlsx' if args.xlsx else args.set}{'_noex' if args.no_examples else ''}{f'_x{args.calls}' if args.calls > 1 else ''}.json"
    out.write_text(
        json.dumps(
            {
                "candidate": args.candidate,
                "model": model,
                "prompt_version": version,
                "cases_source": args.xlsx or args.set,
                "repeats": args.repeats,
                "calls": args.calls,
                "summary": summary,
                "cases": [
                    {
                        "id": c.id,
                        "expected": e.value,
                        "trap": c.trap or c.method,
                        "runs": [
                            {"got": r.got.value if r.got else None, "latency": round(r.latency, 3),
                             "error": r.error, "relations": r.relations, "raw": r.raw}
                            for r in rs
                        ],
                    }
                    for c, e, rs in per_case
                ],
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"\n자세한 결과: {out}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="실험 A: 찾는 LLM 후보 비교")
    parser.add_argument("candidate", choices=sorted(CANDIDATES))
    parser.add_argument("--set", choices=["dev", "devsym", "eval", "hard", "para", "para2", "para3"], default="dev",
                        help="dev = 개발용 V1~V9 + N1~N5, eval = 평가용 초안(C1), hard = 어려운 평가용 초안(C2~C6), para = 표현 바꾸기 검사(C1), para2 = 표현 바꾸기 검사(C2), para3 = 표현 바꾸기 검사(C3~C8), devsym = 개발용 짧은 이름 관계(C2~C8)")
    parser.add_argument("--xlsx", help="시트 7 형식 엑셀 (주면 --set 대신 씀)")
    parser.add_argument("--repeats", type=int, default=1)
    parser.add_argument("--calls", type=int, default=1, help="한 사례를 동시에 몇 번 부를지. 가장 엄격한 판정을 씀 (서비스는 2)")
    parser.add_argument("--no-examples", action="store_true", help="'선 위의 말 예시'를 보내지 않음 (예전 입력과 비교용)")
    parser.add_argument("-v", "--verbose", action="store_true", help="틀린 사례의 관계별 판정 보기")
    args = parser.parse_args()
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")
    return asyncio.run(main_async(args))


if __name__ == "__main__":
    sys.exit(main())
