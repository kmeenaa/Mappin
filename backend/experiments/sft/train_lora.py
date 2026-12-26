"""⑧ 카나나 LoRA 학습 (Colab T4용): sft_train.jsonl로 학습하고 sft_val.jsonl로 검증 손실을 봅니다.

    python -m experiments.sft.train_lora                         # → /content/lora_kanana3b (어댑터만 저장, 수십 MB)
    python -m experiments.sft.train_lora --epochs 2 --out /content/lora_try2

- LoRA: 원래 모델 가중치는 그대로 두고, 작은 덧붙임 행렬만 학습합니다. 결과물은 어댑터 폴더 하나.
- 손실(loss)은 assistant 답(정답 인용 JSON)에만 겁니다. system·user(프롬프트, 아이 말)는 외우지 않게 가립니다.
- T4는 bf16이 안 되어 fp16 혼합 정밀도 + gradient checkpointing으로 메모리를 아낍니다.
- 학습이 끝나면 GPU를 비우고 종료하므로, 같은 Colab에서 바로 vLLM으로 어댑터를 띄워 평가할 수 있습니다.
"""

import argparse
import inspect
import json
import math
import random
from pathlib import Path

import torch
from peft import LoraConfig, get_peft_model
from transformers import (AutoModelForCausalLM, AutoTokenizer, DataCollatorForSeq2Seq, Trainer,
                          TrainingArguments)

OUT = Path(__file__).parent / "out"


def encode(tok, row: dict, max_len: int) -> dict | None:
    """프롬프트 부분은 labels를 -100으로 가려 손실에서 뺌. 너무 길면 None."""
    msgs = row["messages"]
    ids = lambda text: tok(text, add_special_tokens=False)["input_ids"]  # noqa: E731 (버전마다 다른 반환형 피함)
    prompt_ids = ids(tok.apply_chat_template(msgs[:-1], add_generation_prompt=True, tokenize=False))
    full_ids = ids(tok.apply_chat_template(msgs, tokenize=False))
    if full_ids[: len(prompt_ids)] != prompt_ids:  # 템플릿이 앞부분을 바꾸는 경우 대비
        answer = tok(msgs[-1]["content"] + (tok.eos_token or ""), add_special_tokens=False)["input_ids"]
        full_ids = prompt_ids + answer
    if len(full_ids) > max_len:
        return None
    labels = [-100] * len(prompt_ids) + full_ids[len(prompt_ids):]
    return {"input_ids": full_ids, "attention_mask": [1] * len(full_ids), "labels": labels}


def load(tok, split: str, max_len: int, limit: int = 0) -> list[dict]:
    rows = [json.loads(line) for line in (OUT / f"sft_{split}.jsonl").open(encoding="utf-8")][: limit or None]
    data = [e for r in rows if (e := encode(tok, r, max_len))]
    lens = sorted(len(d["input_ids"]) for d in data)
    print(f"{split}: {len(data)}/{len(rows)}줄 (길어서 뺀 줄 {len(rows) - len(data)}), "
          f"토큰 길이 중앙값 {lens[len(lens) // 2]}, 최대 {lens[-1]}")
    return data


def main() -> int:
    p = argparse.ArgumentParser(description="카나나 LoRA SFT")
    p.add_argument("--model", default="kakaocorp/kanana-2-3b-instruct")
    p.add_argument("--out", default="/content/lora_kanana3b")
    p.add_argument("--epochs", type=float, default=3)
    p.add_argument("--lr", type=float, default=2e-4)
    p.add_argument("--rank", type=int, default=16)
    p.add_argument("--max-len", type=int, default=4096)
    p.add_argument("--accum", type=int, default=8, help="몇 줄마다 한 번 가중치를 고칠지 (배치 크기 효과)")
    p.add_argument("--seed", type=int, default=20261226)
    p.add_argument("--limit", type=int, default=0, help="시험용: 앞에서 몇 줄만 (0 = 전부)")
    args = p.parse_args()

    random.seed(args.seed)
    torch.manual_seed(args.seed)
    gpu = torch.cuda.is_available()
    tok = AutoTokenizer.from_pretrained(args.model, trust_remote_code=True)
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    train, val = load(tok, "train", args.max_len, args.limit), load(tok, "val", args.max_len, args.limit)

    model = AutoModelForCausalLM.from_pretrained(args.model, dtype=torch.float16 if gpu else torch.float32, trust_remote_code=True,
                                                 device_map={"": 0} if gpu else None)
    model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})
    model.enable_input_require_grads()
    model = get_peft_model(model, LoraConfig(r=args.rank, lora_alpha=args.rank * 2, lora_dropout=0.05,
                                             target_modules="all-linear", task_type="CAUSAL_LM"))
    for prm in model.parameters():  # fp16 혼합 정밀도: 학습하는 LoRA 가중치는 fp32로
        if prm.requires_grad:
            prm.data = prm.data.float()
    model.print_trainable_parameters()

    steps = math.ceil(len(train) / args.accum) * args.epochs
    wanted = dict(
        output_dir=args.out + "_ckpt", num_train_epochs=args.epochs, learning_rate=args.lr,
        per_device_train_batch_size=1, per_device_eval_batch_size=1, gradient_accumulation_steps=args.accum,
        lr_scheduler_type="cosine", warmup_steps=max(1, round(steps * 0.05)), fp16=gpu, logging_steps=5,
        eval_strategy="epoch", save_strategy="no", report_to="none", seed=args.seed,
    )
    known = inspect.signature(TrainingArguments.__init__).parameters
    if "eval_strategy" not in known and "evaluation_strategy" in known:  # 옛 transformers
        wanted["evaluation_strategy"] = wanted.pop("eval_strategy")
    if dropped := [k for k in wanted if k not in known]:
        print("이 transformers 버전에 없는 설정이라 뺌:", dropped)
    trainer = Trainer(
        model=model,
        args=TrainingArguments(**{k: v for k, v in wanted.items() if k in known}),
        train_dataset=train, eval_dataset=val,
        data_collator=DataCollatorForSeq2Seq(tok, padding=True, label_pad_token_id=-100),
    )
    trainer.train()
    model.save_pretrained(args.out)
    tok.save_pretrained(args.out)
    losses = [(round(h["epoch"], 2), round(h["eval_loss"], 4)) for h in trainer.state.log_history if "eval_loss" in h]
    print("에폭별 검증 손실:", losses)
    (Path(args.out) / "mappin_train_info.json").write_text(json.dumps(
        {**vars(args), "train_rows": len(train), "val_rows": len(val), "eval_loss": losses}, ensure_ascii=False, indent=1))
    print(f"어댑터 저장 → {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
