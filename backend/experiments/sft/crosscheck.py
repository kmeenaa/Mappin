"""⑤ 교차 확인: 생성한 모델(Opus 5.5)과 다른 모델(Sonnet 5.5)이 찾는 LLM 프롬프트(finder-v4)로 같은 아이 말을 따로 풀게 합니다.

    python -m experiments.sft.crosscheck --split train     # checked_{split}.jsonl 중 ④ 통과한 것만

결과가 설계 상태와 같으면 '일치', 다르면 '사람 검토'로 표시합니다 (데이터가 잘못됐거나 정말 어려운 문제).
→ experiments/sft/out/crosschecked_{split}.jsonl
"""

import argparse
import asyncio
import json

from app.judging.rules import RelationInfo, evaluate
from app.judging.statements import Statement
from app.llm.finder_claude import ClaudeFinder
from experiments.sft.content import load
from experiments.sft.design import OUT

MODEL = "claude-sonnet-5-5"


async def solve(finder: ClaudeFinder, item: dict, terms: set[str]) -> dict:
    d = item["design"]
    request = {"question": {"prompt": d["question"]}, "relations": d["relations"], "statements": item["statements"]}
    try:
        response = await finder(request)
    except Exception as exc:  # 교차 확인 실패는 사람 검토로 보냄
        return {"state": None, "error": f"{type(exc).__name__}: {exc}"}
    relations = [RelationInfo(r["id"], r["word_a"], r["word_b"], r["relation"], r["reason"]) for r in d["relations"]]
    statements = [Statement(s["id"], s["source"], s["text"]) for s in item["statements"]]
    result = evaluate(response, relations, statements, terms)
    return {"state": result.state.value, "relations": {r.relation_id: r.status.value for r in result.relations},
            "raw": response["relations"]}


async def main_async(args) -> int:
    content = load(args.xlsx)
    items = [json.loads(line) for line in (OUT / f"checked_{args.split}.jsonl").open(encoding="utf-8")]
    path = OUT / f"crosschecked_{args.split}.jsonl"
    prev = {}  # 같은 아이 말을 이미 교차 확인했으면 다시 부르지 않음
    if path.exists():
        for line in path.open(encoding="utf-8"):
            it = json.loads(line)
            if "error" not in it["crosscheck"]:
                prev[(it["design"]["id"], json.dumps(it["statements"], ensure_ascii=False))] = it["crosscheck"]
    passed = [it for it in items if it["check"]["passed"]]
    reused = []
    todo = []
    for it in passed:
        key = (it["design"]["id"], json.dumps(it["statements"], ensure_ascii=False))
        if key in prev:
            it["crosscheck"] = prev[key]
            reused.append(it)
        else:
            todo.append(it)
    print(f"교차 확인 {len(todo)}줄 (이미 확인한 {len(reused)}줄은 그대로 씀)")
    finder = ClaudeFinder(model=args.model, effort="medium")
    sem = asyncio.Semaphore(args.concurrency)

    async def run(item):
        async with sem:
            item["crosscheck"] = await solve(finder, item, set(content.keywords.get(item["design"]["lesson_id"], [])))
            item["crosscheck"]["model"] = args.model
            item["crosscheck"]["agree"] = item["crosscheck"]["state"] == item["design"]["state"]
            return item

    done = reused + list(await asyncio.gather(*(run(it) for it in todo)))
    agree = 0
    with path.open("w", encoding="utf-8") as f:
        for item in sorted(done, key=lambda x: x["design"]["id"]):
            f.write(json.dumps(item, ensure_ascii=False) + "\n")
            c = item["crosscheck"]
            agree += c["agree"]
            if not c["agree"]:
                print(f"사람 검토 {item['design']['id']} [{item['design']['trap']}] 설계 {item['design']['state']} ≠ "
                      f"{c.get('model')} {c['state']} {c.get('relations') or c.get('error')}")
    print(f"\n교차 확인 일치 {agree}/{len(done)} → {OUT / f'crosschecked_{args.split}.jsonl'}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="SFT 교차 확인 (Sonnet 5.5 + finder-v4)")
    parser.add_argument("--split", choices=["train", "val"], default="train")
    parser.add_argument("--xlsx", default=None)
    parser.add_argument("--concurrency", type=int, default=5)
    parser.add_argument("--model", default=MODEL)
    return asyncio.run(main_async(parser.parse_args()))


if __name__ == "__main__":
    raise SystemExit(main())
