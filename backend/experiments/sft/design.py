"""② 사례 설계표: 차시 × 상태 × 함정 × 입력 모양을 비율대로 뽑습니다. 아이 말은 아직 없음 (③에서 생성).

    python -m experiments.sft.design --split train --n 300     # → experiments/sft/out/design_train.jsonl
    python -m experiments.sft.design --split val --n 100

설계표 한 줄 = 문항 하나 + 관계마다 '아이가 어떻게 말할지'(목표) + 함정 + 입력 모양.
문항 상태는 판정 규칙(app/judging/rules.py)과 같은 방식으로 관계 목표에서 나옵니다:
  하나라도 틀림 → 틀림 / 하나라도 빠짐 → 모름 / 이유가 필요한데 없음 → 헷갈림 / 나머지 → 맞음
"""

import argparse
import json
import random
from collections import Counter
from dataclasses import asdict, dataclass
from pathlib import Path

from experiments.sft.content import DIRECTED, TRAIN_LESSONS, VAL_LESSONS, Content, Question, has_reverse, kind, load

OUT = Path(__file__).parent / "out"

# 상태 비율 (설계 문서 2-4: 틀림을 조금 더)
STATE_WEIGHTS = {"wrong": 0.30, "correct": 0.233, "confused": 0.233, "unknown": 0.234}

# 상태마다 함정 (평가용 시험지와 같은 종류, 소재만 다름). (이름, 필요 조건)
TRAPS = {
    "wrong": [
        ("방향이나 역할을 바꿈", "directed"),
        ("부정문으로 말함", None),
        ("다른 단어와 잘못 이음", None),
        ("맞게 말했다가 틀리게 고침", None),
        ("판서의 선 방향이 거꾸로", "board_directed"),
        ("판서는 맞는데 나중 말로 틀리게 덮음", "board"),
    ],
    "correct": [
        ("아이다운 말", None),
        ("주어 생략 (앞 문장에서 누구인지 분명)", None),
        ("관계는 판서, 이유는 말", "board_reason"),
        ("두 문장에 나눠 말함", None),
        ("한 문장에 여러 관계", "multi"),
        ("틀렸다가 고쳐 말함", None),
        ("정답 이유를 다른 표현으로 말함", "reason"),
    ],
    "confused": [
        ("이유를 뺌", "reason"),
        ("판서로 관계만, 말에도 이유 없음", "board_reason"),
        ("가짜 이유 (정답 이유와 뜻이 다름)", "reason"),
        ("이유와 비슷한 단어만 있음", "reason"),
    ],
    "unknown": [
        ("단어만 늘어놓음", None),
        ("다른 관계만 말함", None),
        ("가리키기만 함 ('얘가 쟤를')", None),
        ("관계없는 사실만 말함", None),
        ("필요한 관계 여러 개 중 하나 빠짐", "multi"),
    ],
}
FORMS = {"speech": 0.45, "both": 0.40, "board": 0.15}  # 말만 / 판서+말 / 판서만
LENGTHS = {"짧게 (1~2문장)": 0.5, "보통 (3~4문장)": 0.35, "길게 (5문장 이상, 딴 얘기 섞임)": 0.15}
NOISE = {"없음": 0.7, "받아쓰기처럼 띄어쓰기·맞춤법 흔들림": 0.3}


@dataclass
class DesignRow:
    id: str
    split: str
    lesson_id: str
    question_id: str
    question: str
    relations: list[dict]  # 문항에 필요한 관계 (as_finder_input 모양)
    targets: dict[str, str]  # 관계 id → correct | no_reason | missing | wrong
    state: str  # 문항 상태 (correct | confused | unknown | wrong)
    trap: str
    trap_relation: str  # 함정을 적용할 관계 id
    form: str
    length: str
    noise: str


def _pick(rng: random.Random, weights: dict[str, float]) -> str:
    return rng.choices(list(weights), weights=list(weights.values()))[0]


def _ok(cond: str | None, q: Question, rel, form: str, lesson_rels: list) -> bool:
    if cond is None:
        return True
    if cond == "multi":
        return len(q.relations) >= 2
    if cond == "reason":
        return rel.reason_needed
    if cond == "directed":
        return kind(rel) in DIRECTED and not has_reverse(rel, lesson_rels)
    if cond == "board":
        return form != "speech"
    if cond == "board_directed":
        return form != "speech" and kind(rel) in DIRECTED and not has_reverse(rel, lesson_rels)
    if cond == "board_reason":
        return form == "both" and rel.reason_needed
    raise ValueError(cond)


def _targets(rng: random.Random, q: Question, state: str, trap_rel, trap: str) -> dict[str, str] | None:
    """관계마다 목표. 함정 관계가 문항 상태를 만들고, 나머지 관계는 그 상태를 깨지 않는 범위에서 섞음."""
    others = [r for r in q.relations if r.id != trap_rel.id]
    t = {}
    if state == "correct":
        t = {r.id: "correct" for r in q.relations}
    elif state == "confused":
        t[trap_rel.id] = "no_reason"
        for r in others:  # 다른 관계는 맞음 또는 이유 없음 (빠짐·틀림은 안 됨)
            t[r.id] = rng.choice(["correct", "no_reason"]) if r.reason_needed else "correct"
    elif state == "unknown":
        t[trap_rel.id] = "missing"
        for r in others:
            t[r.id] = "missing" if "하나 빠짐" not in trap and rng.random() < 0.5 else rng.choice(["correct", "no_reason"])
            if t[r.id] == "no_reason" and not r.reason_needed:
                t[r.id] = "correct"
    elif state == "wrong":
        t[trap_rel.id] = "wrong"
        for r in others:
            t[r.id] = rng.choice(["correct", "correct", "no_reason", "missing"])
            if t[r.id] == "no_reason" and not r.reason_needed:
                t[r.id] = "correct"
    return t


def make(content: Content, split: str, n: int, seed: int) -> list[DesignRow]:
    lessons = TRAIN_LESSONS if split == "train" else VAL_LESSONS
    questions = content.lesson_questions(lessons)
    lesson_rels = {
        lesson: [r for q in content.lesson_questions((lesson,)) for r in q.relations] for lesson in lessons
    }
    rng = random.Random(seed)
    rows: list[DesignRow] = []
    states = [s for s, w in STATE_WEIGHTS.items() for _ in range(round(w * n))][:n]
    while len(states) < n:
        states.append("wrong")
    rng.shuffle(states)
    for i, state in enumerate(states):
        for _ in range(200):  # 조건에 맞는 조합이 나올 때까지 다시 뽑음
            q = rng.choice(questions)
            form = _pick(rng, FORMS)
            trap, cond = rng.choice(TRAPS[state])
            rel = rng.choice(q.relations)
            if not _ok(cond, q, rel, form, lesson_rels[q.lesson_id]):
                continue
            if state == "confused" and not rel.reason_needed:
                continue
            targets = _targets(rng, q, state, rel, trap)
            rows.append(DesignRow(
                id=f"{split[0].upper()}{i + 1:04d}", split=split, lesson_id=q.lesson_id, question_id=q.id,
                question=q.prompt, relations=[r.as_finder_input() for r in q.relations], targets=targets,
                state=state, trap=trap, trap_relation=rel.id, form=form,
                length=_pick(rng, LENGTHS), noise=_pick(rng, NOISE),
            ))
            break
        else:
            raise RuntimeError(f"{state} 상태에 맞는 조합을 찾지 못했습니다.")
    return rows


def main() -> int:
    parser = argparse.ArgumentParser(description="SFT 사례 설계표 만들기")
    parser.add_argument("--split", choices=["train", "val"], default="train")
    parser.add_argument("--n", type=int, default=300)
    parser.add_argument("--seed", type=int, default=20261224)
    parser.add_argument("--xlsx", default=None, help="콘텐츠 엑셀 (기본: ~/Downloads/Mappin 단원·문항 데이터 양식.xlsx)")
    args = parser.parse_args()

    rows = make(load(args.xlsx), args.split, args.n, args.seed)
    OUT.mkdir(exist_ok=True)
    path = OUT / f"design_{args.split}.jsonl"
    with path.open("w", encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps(asdict(row), ensure_ascii=False) + "\n")

    print(f"{len(rows)}줄 → {path}")
    for name, key in [("상태", "state"), ("차시", "lesson_id"), ("입력 모양", "form"), ("길이", "length"), ("받아쓰기 흔들림", "noise")]:
        print(f"  {name}: {dict(Counter(getattr(r, key) for r in rows).most_common())}")
    print(f"  함정: {dict(Counter((r.state, r.trap) for r in rows).most_common(8))} ...")
    print(f"  관계 수: {dict(sorted(Counter(len(r.relations) for r in rows).items()))}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
