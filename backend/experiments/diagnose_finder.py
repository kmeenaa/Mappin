"""실험 A 결과 파일 진단: 점수가 낮을 때 '판단력' 문제인지 '형식' 문제인지 가릅니다.

    python -m experiments.diagnose_finder experiments/results/<파일>.json [다른 파일 ...]

틀린 실행 하나하나를 아래 순서로 원인 하나에 넣습니다 (앞의 원인이 먼저).
  1. 실패        : 오류·시간 초과·답이 잘림 (JSON이 깨지면 여기로 옴)
  2. 관계 빠짐    : 모델 답에 relations가 비었거나, relation_id를 틀리게 적어 관계를 못 맞춤 → 대부분 모름이 됨
  3. 인용 버려짐  : 모델이 고른 인용이 아이 말에 그대로 없어서 규칙이 버림
  4. 판단         : 형식과 인용은 멀쩡한데 고른 내용이 틀림
그리고 예상 상태 × 나온 상태 표로 한쪽 상태로 쏠리는지 봅니다.
"""

import json
import sys
from collections import Counter
from pathlib import Path

STATES = ["correct", "confused", "unknown", "wrong", None]
KO = {"correct": "맞음", "confused": "헷갈림", "unknown": "모름", "wrong": "틀림", None: "실패"}


def cause(run: dict) -> str | None:
    """틀린 실행의 원인 하나. 맞은 실행은 부르지 않습니다."""
    if run.get("got") is None:
        return "1. 실패"
    expected_ids = {r["id"] for r in run.get("relations") or []}
    raw_items = (run.get("raw") or {}).get("relations") or []
    raw_ids = {item.get("relation_id") for item in raw_items if isinstance(item, dict)}
    if expected_ids - raw_ids:
        return "2. 관계 빠짐"
    if any(k for r in run["relations"] for k in r.get("rejected", []) if not k.startswith("relation:")):
        return "3. 인용 버려짐"
    return "4. 판단"


def report(path: Path) -> None:
    d = json.loads(path.read_text(encoding="utf-8"))
    print(f"\n=== {d.get('candidate')} ({d.get('model')}, {d.get('prompt_version')}, {d.get('cases_source')}) — {path.name}")
    s = d.get("summary", {})
    print(f"정확도 {s.get('accuracy_pct')}% · 실패율 {s.get('failure_pct')}% · 인용 통과율 {s.get('quote_pass_pct')}%"
          f" · 출력 토큰 {s.get('tokens_per_case')}")

    matrix: Counter = Counter()
    causes: Counter = Counter()
    errors: Counter = Counter()
    rejected_kinds: Counter = Counter()
    examples: dict[str, list[str]] = {}
    n = 0
    for case in d["cases"]:
        for run in case["runs"]:
            n += 1
            matrix[(case["expected"], run.get("got"))] += 1
            for r in run.get("relations") or []:
                for k in r.get("rejected", []):
                    rejected_kinds[k] += 1
            if run.get("got") == case["expected"]:
                continue
            c = cause(run)
            causes[c] += 1
            if c == "1. 실패":
                errors[(run.get("error") or "")[:120]] += 1
            ex = examples.setdefault(c, [])
            if len(ex) < 3:
                raw = json.dumps(run.get("raw") or run.get("error"), ensure_ascii=False)[:300]
                ex.append(f"{case['id']} 예상 {KO[case['expected']]} → {KO[run.get('got')]}: {raw}")

    wrong_total = sum(causes.values())
    print(f"\n틀린 실행 {wrong_total}/{n}건의 원인")
    for c in ["1. 실패", "2. 관계 빠짐", "3. 인용 버려짐", "4. 판단"]:
        print(f"  {c:10} {causes[c]:3}건")
    if errors:
        print("  실패 내용:", *[f"\n    {k} ×{v}" for k, v in errors.most_common(5)])
    if rejected_kinds:
        print("  버려진 인용 종류:", dict(rejected_kinds))

    print("\n예상(줄) × 나온 상태(칸)")
    print("        " + "".join(f"{KO[g]:>6}" for g in STATES))
    for e in STATES[:-1]:
        row = [matrix[(e, g)] for g in STATES]
        if sum(row):
            print(f"  {KO[e]:5}" + "".join(f"{v:>7}" for v in row))
    got = Counter(g for (_, g), v in matrix.items() for _ in range(v))
    top, top_n = got.most_common(1)[0]
    if top_n / n >= 0.7:
        print(f"  ⚠ 나온 상태의 {100 * top_n / n:.0f}%가 '{KO[top]}' — 한쪽으로 쏠림")

    for c, ex in examples.items():
        print(f"\n[{c}] 예시")
        for line in ex:
            print("  " + line)


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    for arg in sys.argv[1:]:
        report(Path(arg))
