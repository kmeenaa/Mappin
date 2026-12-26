"""⑦ 학습 파일 저장: 교차 확인까지 통과한 사례를 카나나 SFT용 JSONL(chat 형식)로 씁니다.

    python -m experiments.sft.export --split train      # → experiments/sft/out/sft_{split}.jsonl

한 줄 = {"messages": [system(finder 프롬프트), user(실제 서비스와 같은 입력), assistant(정답 인용 JSON)], "meta": {...}}
프롬프트는 서비스와 같은 app/llm/finder_prompt.py (지금 finder-v4)를 그대로 씁니다.
사람 검토에서 뺄 사례는 out/review_{split}.json 의 "reject", 교차 확인은 달랐지만 살릴 사례는 "keep"에 적습니다.
"""

import argparse
import json

from app.llm.finder_prompt import PROMPT_VERSION, SYSTEM, user_message
from experiments.sft.design import OUT


def main() -> int:
    parser = argparse.ArgumentParser(description="SFT 학습 파일 저장")
    parser.add_argument("--split", choices=["train", "val"], default="train")
    args = parser.parse_args()

    review_path = OUT / f"review_{args.split}.json"
    review = json.loads(review_path.read_text(encoding="utf-8")) if review_path.exists() else {}
    rejected = set(review.get("reject", []))
    rescued = set(review.get("keep", []))  # 교차 확인은 달랐지만 사람이 설계가 맞다고 본 사례
    items = [json.loads(line) for line in (OUT / f"crosschecked_{args.split}.jsonl").open(encoding="utf-8")]
    kept = [it for it in items if (it["crosscheck"]["agree"] or it["design"]["id"] in rescued)
            and it["design"]["id"] not in rejected]

    path = OUT / f"sft_{args.split}.jsonl"
    with path.open("w", encoding="utf-8") as f:
        for it in kept:
            d = it["design"]
            request = {"question": {"prompt": d["question"]}, "relations": d["relations"], "statements": it["statements"]}
            f.write(json.dumps({
                "messages": [
                    {"role": "system", "content": SYSTEM},
                    {"role": "user", "content": user_message(request)},
                    {"role": "assistant", "content": json.dumps(it["label"], ensure_ascii=False)},
                ],
                "meta": {"id": d["id"], "lesson": d["lesson_id"], "state": d["state"], "trap": d["trap"],
                         "prompt_version": PROMPT_VERSION, "gen": it.get("gen_version"),
                         "gen_model": it.get("gen_model"), "crosscheck_model": it["crosscheck"].get("model")},
            }, ensure_ascii=False) + "\n")
    print(f"{len(kept)}개 저장 (교차 확인 불일치 {sum(not i['crosscheck']['agree'] for i in items)}개, "
          f"그중 사람이 살린 {len(rescued)}개, 사람 검토 제외 {len(rejected)}개) → {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
