"""③ 아이 말 생성: 설계표 한 줄 → 아이의 판서·설명 + 관계마다 정답 인용 (Claude Opus 5.5).

    python -m experiments.sft.generate --split train --limit 20      # 앞에서 20줄만 (시험 생성)
    python -m experiments.sft.generate --split train                  # 전부 (이미 만든 줄은 건너뜀)

결과: experiments/sft/out/generated_{split}.jsonl (한 줄 = 설계 + statements + 정답 인용 + 사용량)
약관 메모: Claude 출력만 씀 (정보 추출 특화 모델의 학습 데이터). GPT 출력은 쓰지 않음.
"""

import argparse
import asyncio
import json
from pathlib import Path

import anthropic

from experiments.sft.content import BANNED
from experiments.sft.design import OUT

MODEL = "claude-opus-5-5"  # 기본값. --model 로 바꿀 수 있음
PRICE = {"claude-opus-5-5": (4, 20), "claude-sonnet-5-5": (2, 10), "claude-haiku-5-5": (0.10, 0.50)}  # $/1M 입력·출력
GEN_VERSION = "gen-v1"

KIND_MEANING = {
    "소속": "A는 B에 속한다 (A 카드를 B 상자에 넣음)",
    "기능": "A가 하는 일이 B다",
    "이동": "A에서 B로 간다 (방향 중요)",
    "통과": "A가 B를 지나간다",
    "흡수": "A가 B를 빨아들인다",
    "배출": "A가 B를 내보낸다",
    "운반": "A가 B를 나른다",
    "생산": "A가 B를 만든다 / A에서 B가 생긴다",
    "저장": "A가 B를 모아 둔다",
    "(+)": "A가 늘거나 움직이면 B도 같은 쪽으로 늘거나 움직인다",
    "(−)": "A가 늘면 B는 줄어든다 / A가 B를 막는다",
}
TARGET_MEANING = {
    "correct": "관계를 맞게 말한다. 이유가 필요한 관계면 정답 이유와 같은 뜻의 이유도 아이 말투로 말한다.",
    "no_reason": "관계는 맞게 말하지만, 정답 이유는 말하지 않는다 (이유를 빼거나, 뜻이 다른 가짜 이유, 또는 비슷한 단어만).",
    "missing": "이 관계를 말하지 않는다 (아예 안 하거나, 단어만 늘어놓거나, 누구인지 모르게 '얘가 쟤를'처럼 말하거나, 관계없는 말).",
    "wrong": "이 관계를 틀리게 말한다 (방향·역할을 바꾸거나, 부정하거나, 다른 단어와 잇는다). 이 관계에 대해 마지막으로 한 말이 틀린 말이어야 한다.",
}

SYSTEM = f"""\
너는 초등학교 5학년 과학 수업 데이터를 만드는 작가야.
아이가 'AI 학생'에게 과학 내용을 가르치는 장면에서, 아이가 그린 판서와 아이가 한 설명을 지어내.
이 데이터는 'AI 학생이 무엇을 배웠는지 판정하는 모델'을 훈련하는 데 쓰여. 그래서 설계표에 적힌 대로 정확히 만들어야 해.

판서 (board) 한 줄의 형식 — 이 형식 말고는 쓰지 마:
- "A -말-> B": A에서 B로 화살표를 긋고 선 위에 '말'을 씀. 예) "뿌리 -빨아들여요-> 물"
- "A -> B": 선 위에 말 없이 A와 B를 이음
- "A 카드는 B 상자에 있음": A 카드를 B 상자에 넣음
- "A: 메모": A 카드에 붙인 메모

설명 (explanations): 아이가 AI 학생에게 반말로 한 말. 설명이 두 번 이상이면 나중 것이 더 나중에 한 말이야.
- 초등학생 말투로, 자연스럽게. 어른 교과서 문장을 그대로 쓰지 마.
- 정답 이유(reason)가 있어도 그 문장을 베끼지 말고 아이 말로 바꿔 말해.
- 다음 단어는 절대 쓰지 마 (다른 차시 단어): {", ".join(sorted(BANNED))}
- 나쁜 말, 놀리는 말은 쓰지 마.

정답 인용 (quotes): 관계마다 세 칸을 적어.
- relation_quote: 관계를 맞게 말한 곳 / reason_quote: 정답 이유와 같은 뜻의 이유를 말한 곳 / wrong_quote: 틀리게 말한 곳
- 해당하는 말이 없으면 빈 문자열 "".
- 인용은 판서 한 줄 또는 설명 한 개 안에 **글자 그대로** 있는 부분이어야 해 (띄어쓰기·맞춤법이 흔들렸으면 흔들린 그대로).
- 같은 말이 여러 곳에 있으면 가장 나중에 한 말을 인용해.
- 이유가 필요 없는 관계(reason이 "(이유 없어도 맞음)")는 reason_quote를 비워 둬.
"""

OUTPUT_SCHEMA = {
    "type": "object",
    "properties": {
        "board": {"type": "array", "items": {"type": "string"}},
        "explanations": {"type": "array", "items": {"type": "string"}},
        "quotes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "relation_id": {"type": "string"},
                    "relation_quote": {"type": "string"},
                    "reason_quote": {"type": "string"},
                    "wrong_quote": {"type": "string"},
                },
                "required": ["relation_id", "relation_quote", "reason_quote", "wrong_quote"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["board", "explanations", "quotes"],
    "additionalProperties": False,
}

FORM_TEXT = {
    "speech": "설명만 (board는 빈 목록)",
    "board": "판서만 (explanations는 빈 목록)",
    "both": "판서와 설명 둘 다",
}


def user_message(row: dict) -> str:
    lines = [f"문항: {row['question']}", "", "필요한 관계와, 이 장면에서 아이가 각 관계를 어떻게 말할지:"]
    for r in row["relations"]:
        meaning = KIND_MEANING.get(r["relation"], r["relation"])
        target = row["targets"][r["id"]]
        lines.append(
            f"- {r['id']}: A={r['word_a']}, B={r['word_b']}, 관계={r['relation']} ({meaning}), 정답 이유={r['reason']}\n"
            f"  → {target}: {TARGET_MEANING[target]}"
        )
    lines += [
        "",
        f"함정 (관계 {row['trap_relation']}에 적용): {row['trap']}",
        f"입력 모양: {FORM_TEXT[row['form']]}",
        f"설명 길이: {row['length']}",
        f"받아쓰기 흔들림: {row['noise']}",
    ]
    return "\n".join(lines)


def _find(text: str, board: list[str], explanations: list[str]) -> str:
    """인용이 있는 statement id (가장 나중 것). 없으면 ''. 검사는 ④에서 다시 함."""
    found = ""
    for i, line in enumerate(board):
        if text and text in line:
            found = f"b{i + 1}"
    for i, line in enumerate(explanations):
        if text and text in line:
            found = f"e{i + 1}"
    return found


def label(row: dict, out: dict) -> dict:
    """생성 결과 → 찾는 LLM의 정답 출력 (finder 출력 모양, 빈 인용은 빈 문자열)."""
    by_id = {q["relation_id"]: q for q in out["quotes"]}
    reason_free = {r["id"] for r in row["relations"] if "이유없어도맞음" in r["reason"].replace(" ", "")}
    items = []
    for r in row["relations"]:
        q = by_id.get(r["id"], {})
        item = {"relation_id": r["id"]}
        for kind in ("relation", "reason", "wrong"):
            text = (q.get(f"{kind}_quote") or "").strip()
            if kind == "reason" and r["id"] in reason_free:
                text = ""
            item[f"{kind}_quote"] = {"statement_id": _find(text, out["board"], out["explanations"]) if text else "", "text": text}
        items.append(item)
    return {"relations": items}


async def generate_one(client: anthropic.AsyncAnthropic, row: dict, model: str = MODEL) -> dict:
    # 서버 측 fallbacks는 Opus·Sonnet만 지원 (Haiku는 거절되면 오류로 남김)
    extra = {"betas": ["server-side-fallback-2026-07-01"], "fallbacks": "default"} if "haiku" not in model else {}
    response = await client.beta.messages.create(
        model=model,
        max_tokens=16000,
        system=SYSTEM,
        messages=[{"role": "user", "content": user_message(row)}],
        output_config={"effort": "medium", "format": {"type": "json_schema", "schema": OUTPUT_SCHEMA}},
        **extra,
    )
    if response.stop_reason in ("refusal", "max_tokens"):
        return {"design": row, "error": response.stop_reason}
    out = json.loads(next(b.text for b in response.content if b.type == "text"))
    statements = [{"id": f"b{i + 1}", "source": "board", "text": t} for i, t in enumerate(out["board"])]
    statements += [{"id": f"e{i + 1}", "source": "speech", "text": t} for i, t in enumerate(out["explanations"])]
    return {
        "design": row,
        "gen_model": response.model,
        "gen_version": GEN_VERSION,
        "statements": statements,
        "label": label(row, out),
        "raw": out,
        "usage": {"input_tokens": response.usage.input_tokens, "output_tokens": response.usage.output_tokens},
    }


async def main_async(args) -> int:
    design = [json.loads(line) for line in (OUT / f"design_{args.split}.jsonl").open(encoding="utf-8")]
    path = OUT / f"generated_{args.split}.jsonl"
    old = [json.loads(line) for line in path.open(encoding="utf-8")] if path.exists() else []
    kept = [r for r in old if "error" not in r]  # 오류 난 줄은 지우고 다시 생성
    if len(kept) < len(old):
        path.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in kept), encoding="utf-8")
    done = {r["design"]["id"] for r in kept}
    todo = [r for r in design[: args.limit or None] if r["id"] not in done]
    print(f"설계 {len(design)}줄 중 {len(todo)}줄 생성 (이미 {len(done)}줄 있음), 모델 {args.model}")

    client = anthropic.AsyncAnthropic()
    sem = asyncio.Semaphore(args.concurrency)
    total_in = total_out = 0

    async def run(row: dict) -> dict:
        async with sem:
            try:
                return await generate_one(client, row, args.model)
            except anthropic.APIError as exc:
                return {"design": row, "error": f"{type(exc).__name__}: {exc}"}

    with path.open("a", encoding="utf-8") as f:
        for coro in asyncio.as_completed([run(r) for r in todo]):
            result = await coro
            f.write(json.dumps(result, ensure_ascii=False) + "\n")
            f.flush()
            u = result.get("usage") or {}
            total_in += u.get("input_tokens", 0)
            total_out += u.get("output_tokens", 0)
            print(f"  {result['design']['id']} {'오류: ' + result['error'] if 'error' in result else '완료'}")

    pin, pout = PRICE.get(args.model, (4, 20))
    usd = total_in * pin / 1e6 + total_out * pout / 1e6
    print(f"토큰 입력 {total_in} / 출력 {total_out} → 약 ${usd:.2f} (약 {usd * 1450:.0f}원) → {path}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="SFT 아이 말 생성 (Claude Opus 5.5)")
    parser.add_argument("--split", choices=["train", "val"], default="train")
    parser.add_argument("--limit", type=int, default=0, help="설계표 앞에서 몇 줄만 (0 = 전부)")
    parser.add_argument("--concurrency", type=int, default=5)
    parser.add_argument("--model", default=MODEL, choices=list(PRICE))
    return asyncio.run(main_async(parser.parse_args()))


if __name__ == "__main__":
    raise SystemExit(main())
