"""실험 A의 비교 후보: 임베딩(KURE-v1)으로 만든 찾는 함수.

방법 (실험 체크리스트 'A. 후보 2'):
- 아이의 판서·설명을 조각으로 나눕니다 (설명은 . , ! ? 줄바꿈으로 자르고, 판서 문장은 통째로).
- 정답 관계 문장, 정답 이유 문장과 뜻이 가장 비슷한 조각을 고르고, 비슷한 정도가 기준값 이상이면 인용으로 냅니다.
- 반대되는 말(wrong_quote)은 내지 않습니다. 임베딩은 '비슷한지'만 재고 '반대인지'는 알 수 없기 때문입니다.
  이것이 임베딩의 한계이며, 실험에서 숫자로 보여 줄 부분입니다.

기준값은 개발용 사례(V1~V9)로만 정합니다: python -m experiments.tune_embedding
"""

import re

import numpy as np

MODEL_NAME = "nlpai-lab/KURE-v1"
_SPLIT = re.compile(r"[.,!?\n]")
_model = None


def _load():
    global _model
    if _model is None:
        from sentence_transformers import SentenceTransformer

        _model = SentenceTransformer(MODEL_NAME)
    return _model


class EmbeddingFinder:
    model = MODEL_NAME
    prompt_version = "-"

    def __init__(self, relation_threshold: float, reason_threshold: float):
        self.relation_threshold = relation_threshold
        self.reason_threshold = reason_threshold
        self._cache: dict[str, np.ndarray] = {}  # 같은 문장을 다시 계산하지 않음 (기준값 찾기 때 빠르게)

    def _embed(self, texts: list[str]) -> np.ndarray:
        missing = [t for t in dict.fromkeys(texts) if t not in self._cache]
        if missing:
            for text, vec in zip(missing, _load().encode(missing, normalize_embeddings=True), strict=True):
                self._cache[text] = vec
        return np.stack([self._cache[t] for t in texts])

    @staticmethod
    def pieces(statements: list[dict]) -> list[tuple[str, str]]:
        """(statement_id, 조각). 오래된 것부터."""
        out = []
        for s in statements:
            parts = [s["text"]] if s["source"] == "board" else _SPLIT.split(s["text"])
            out += [(s["id"], p.strip()) for p in parts if p.strip()]
        return out

    def _best(self, target: str, pieces: list[tuple[str, str]], vecs: np.ndarray, threshold: float) -> dict | None:
        scores = vecs @ self._embed([target])[0]
        best = max(range(len(pieces)), key=lambda i: (scores[i], i))  # 점수가 같으면 나중 조각
        if scores[best] < threshold:
            return None
        sid, text = pieces[best]
        return {"statement_id": sid, "text": text}

    async def __call__(self, request: dict) -> dict:
        pieces = self.pieces(request["statements"])
        out = []
        if pieces:
            vecs = self._embed([p for _, p in pieces])
        for relation in request["relations"]:
            out.append(
                {
                    "relation_id": relation["id"],
                    "relation_quote": self._best(relation["relation"], pieces, vecs, self.relation_threshold) if pieces else None,
                    "reason_quote": self._best(relation["reason"], pieces, vecs, self.reason_threshold) if pieces else None,
                    "wrong_quote": None,
                }
            )
        return {"relations": out, "model": self.model, "prompt_version": self.prompt_version}
