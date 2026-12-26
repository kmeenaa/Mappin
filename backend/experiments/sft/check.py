"""④ 자동 검사: 생성된 사례가 설계대로인지 판정 규칙으로 확인합니다.

    python -m experiments.sft.check --split train       # → experiments/sft/out/checked_{split}.jsonl + 요약

검사 (하나라도 걸리면 탈락, 이유를 남김):
  1. 생성 오류가 없는가
  2. 정답 인용이 아이 말에 글자 그대로 있는가 (quotes.locate)
  3. 판정 규칙이 낸 관계별 상태와 문항 상태가 설계와 같은가 (rules.evaluate, '이유 없어도 맞음' 포함)
  4. 평가 차시(C1) 단어가 없는가
  5. 입력 모양이 설계와 같은가 (말만이면 판서가 없어야 함 등)
"""

import argparse
import json
from collections import Counter

from app.judging.rules import RelationInfo, RelationStatus, evaluate
from app.judging.statements import Statement
from experiments.sft.content import banned_words, load
from experiments.sft.design import OUT

# 설계 목표 → 규칙이 내야 할 관계 상태 ('이유 없어도 맞음' 관계는 이유가 없어도 맞음)
EXPECT = {"correct": RelationStatus.CORRECT, "no_reason": RelationStatus.NO_REASON,
          "missing": RelationStatus.MISSING, "wrong": RelationStatus.WRONG}


def to_backend(label: dict) -> dict:
    """빈 인용("")은 없는 것(None)으로."""
    return {"relations": [
        {"relation_id": it["relation_id"],
         **{f"{k}_quote": (it[f"{k}_quote"] if it[f"{k}_quote"]["text"] else None) for k in ("relation", "reason", "wrong")}}
        for it in label["relations"]
    ]}


def check(item: dict, keyword_terms: set[str]) -> list[str]:
    if "error" in item:
        return [f"생성 오류: {item['error']}"]
    d = item["design"]
    problems = []
    statements = [Statement(s["id"], s["source"], s["text"]) for s in item["statements"]]
    relations = [RelationInfo(r["id"], r["word_a"], r["word_b"], r["relation"], r["reason"]) for r in d["relations"]]
    result = evaluate(to_backend(item["label"]), relations, statements, keyword_terms)

    for r in result.relations:
        dropped = [k for k in r.rejected if not k.startswith("relation:")]
        if dropped:
            problems.append(f"{r.relation_id} 인용이 아이 말에 없음: {dropped}")
        if "relation:word_list" in r.rejected:
            problems.append(f"{r.relation_id} 관계 인용이 단어 나열로 버려짐")
        rel = next(x for x in relations if x.id == r.relation_id)
        want = EXPECT[d["targets"][r.relation_id]]
        if want == RelationStatus.NO_REASON and not rel.reason_needed:
            want = RelationStatus.CORRECT
        if r.status != want:
            problems.append(f"{r.relation_id} 설계 {want.value} ≠ 규칙 {r.status.value}")
    if result.state.value != d["state"]:
        problems.append(f"문항 상태: 설계 {d['state']} ≠ 규칙 {result.state.value}")

    text = " ".join(s.text for s in statements)
    if found := banned_words(text):
        problems.append(f"평가 차시 단어: {found}")
    has_board = any(s.source == "board" for s in statements)
    has_speech = any(s.source == "speech" for s in statements)
    if (d["form"] == "speech" and (has_board or not has_speech)) or (d["form"] == "board" and (has_speech or not has_board)) \
            or (d["form"] == "both" and not (has_board and has_speech)):
        problems.append(f"입력 모양: 설계 {d['form']}, 판서 {has_board} 설명 {has_speech}")
    return problems


def main() -> int:
    parser = argparse.ArgumentParser(description="SFT 생성 결과 자동 검사")
    parser.add_argument("--split", choices=["train", "val"], default="train")
    parser.add_argument("--xlsx", default=None)
    args = parser.parse_args()

    content = load(args.xlsx)
    items = [json.loads(line) for line in (OUT / f"generated_{args.split}.jsonl").open(encoding="utf-8")]
    reasons = Counter()
    passed = 0
    with (OUT / f"checked_{args.split}.jsonl").open("w", encoding="utf-8") as f:
        for item in sorted(items, key=lambda x: x["design"]["id"]):
            terms = set(content.keywords.get(item["design"]["lesson_id"], []))
            problems = check(item, terms)
            item["check"] = {"passed": not problems, "problems": problems}
            passed += not problems
            for p in problems:
                reasons[p.split(":")[0].split(" ", 1)[-1] if p[0] == "R" else p.split(":")[0]] += 1
            f.write(json.dumps(item, ensure_ascii=False) + "\n")
            mark = "통과" if not problems else "탈락"
            print(f"{mark} {item['design']['id']} [{item['design']['state']} / {item['design']['trap']}]"
                  + ("" if not problems else "  ← " + " | ".join(problems)))
    print(f"\n통과 {passed}/{len(items)}  탈락 이유: {dict(reasons.most_common())}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
