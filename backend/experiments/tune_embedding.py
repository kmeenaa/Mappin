"""임베딩 후보의 기준값(얼마나 비슷해야 인용으로 인정할지)을 개발용 사례 V1~V9로만 정합니다.

    python -m experiments.tune_embedding

관계 기준값과 이유 기준값을 0.50~0.95에서 0.025 간격으로 모두 시험해, 개발용 정확도가 가장 높은 조합을 고릅니다.
같은 정확도가 여럿이면 더 엄격한(큰) 기준값을 고릅니다. 애매하면 인정하지 않는 쪽이 가장 나쁜 오류를 줄이기 때문입니다.
정한 값은 experiments/candidates.py의 EMBEDDING_THRESHOLDS에 적습니다. 평가용 사례는 여기서 쓰지 않습니다.
"""

import asyncio

import numpy as np

from app.judging.cases import STATE_NAMES, case_statements
from app.judging.rules import evaluate

from experiments.embedding_finder import EmbeddingFinder
from experiments.finder_eval import load_cases


async def accuracy(finder, cases, content) -> float:
    by_id = {c.id: c for c in cases}
    ok = 0
    for case in cases:
        relations = content.relations_by_question[case.question_id]
        statements = case_statements(case, by_id)
        request = {
            "relations": [r.as_finder_input() for r in relations],
            "statements": [{"id": s.id, "source": s.source, "text": s.text} for s in statements],
        }
        state = evaluate(await finder(request), relations, statements, content.keyword_terms).state
        ok += state == STATE_NAMES[case.expected]
    return ok / len(cases)


async def main() -> None:
    cases, content, _ = load_cases("dev", None)
    cases = [c for c in cases if c.expected in STATE_NAMES]
    finder = EmbeddingFinder(0, 0)
    grid = [round(x, 3) for x in np.arange(0.50, 0.951, 0.025)]
    results = []
    for rel in grid:
        for rea in grid:
            finder.relation_threshold, finder.reason_threshold = rel, rea
            results.append((await accuracy(finder, cases, content), rel, rea))
    best = max(results)
    print(f"개발용 {len(cases)}개 기준 최고 정확도 {best[0]:.1%}: 관계 기준값 {best[1]}, 이유 기준값 {best[2]}")
    ties = sorted({(r, e) for a, r, e in results if a == best[0]})
    print(f"같은 정확도 조합 {len(ties)}개 (관계, 이유): {ties[:8]}{' ...' if len(ties) > 8 else ''}")


if __name__ == "__main__":
    asyncio.run(main())
