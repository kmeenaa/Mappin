"""⑥ 사람 검토: 교차 확인까지 마친 사례를 엑셀 검토표로 만들고, 채운 표에서 판단을 읽어 옵니다.

    python -m experiments.sft.review make --split train                       # 아직 안 본 줄 전부 → out/검토표_train.xlsx
    python -m experiments.sft.review make --split train --sample 0.1 --out 검토표_train_2차.xlsx
        # 아직 안 본 줄 중 교차 확인 불일치 전부 + 일치한 줄의 무작위 10%
    python -m experiments.sft.review apply --split train --out 검토표_train_2차.xlsx
        # 채운 표 → out/review_train.json 에 더해 씀 (export.py가 읽음)

검토 칸 4개 (O = 문제없음, X = 문제있음) + 최종 판단:
  1. 아이 말이 자연스러운가   2. 함정이 설계대로 들어갔나   3. 정답 인용이 맞나   4. 과학 내용이 맞나 (관계표 기준)
  최종: '사용' 또는 '제외'. 비워 두면 '사용'. X가 하나라도 있으면 보통 '제외'.
  교차 확인 불일치 줄은 비워 두면 '제외'. 설계가 맞다고 보면 '사용'이라고 적어야 학습에 들어갑니다.
"""

import argparse
import json
import random

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from experiments.sft.design import OUT

ST = {"correct": "맞음", "confused": "헷갈림", "unknown": "모름", "wrong": "틀림", None: "실패"}
TG = {"correct": "맞게 (이유까지)", "no_reason": "맞게 (이유 없이)", "missing": "말 안 함", "wrong": "틀리게"}
RS = {"CORRECT": "맞게 (이유까지)", "NO_REASON": "맞게 (이유 없이)", "MISSING": "말 안 함", "WRONG": "틀리게"}
CHECKS = ["① 아이 말 자연스러움", "② 함정 맞음", "③ 정답 인용 맞음", "④ 과학 내용 맞음"]
HEAD = ["번호", "차시", "문항", "목표 상태", "함정", "관계 (목표)", "판서", "설명", "정답 인용", "교차 확인",
        *CHECKS, "최종 (사용/제외)", "메모"]
WIDTHS = [8, 5, 24, 8, 18, 38, 26, 50, 42, 22, 10, 10, 10, 10, 10, 24]
GUIDE = """\
검토 방법 (한 줄에 1~2분)

1. 왼쪽 '관계 (목표)'와 '함정'을 먼저 읽어요. → 이 사례가 무엇을 만들려고 했는지
2. '판서'와 '설명'을 읽어요. → 실제로 만들어진 아이 말
3. '정답 인용'을 읽어요. → 찾는 LLM이 찾아야 할 정답 (카나나가 배울 내용)
4. 네 칸에 O(문제없음) / X(문제있음)를 적어요.
   ① 아이 말 자연스러움: 초5가 AI 학생에게 말하는 것처럼 들리나? 너무 어른스럽거나 어색하면 X
   ② 함정 맞음: '함정'에 적힌 상황이 실제로 들어갔나? (예: '부정문'인데 부정문이 없으면 X)
   ③ 정답 인용 맞음: 정답 인용이 맞는 곳을 가리키나? ('라벨 기준' 시트 참고)
      - 더 알맞은 곳이 있거나, 있어야 할 인용이 빠졌거나, 없어야 할 인용이 있으면 X (메모에 이유)
   ④ 과학 내용 맞음: 아이가 '맞게' 말한 부분이 과학적으로 맞나? (틀리게 말하기로 한 부분은 틀려야 정상)
5. 최종: X가 있으면 '제외', 없으면 비워 두거나 '사용'.

'교차 확인' 칸이 '불일치'인 줄
  다른 모델(Sonnet)이 같은 아이 말을 풀었더니 목표 상태와 다르게 나온 줄이에요.
  누가 맞는지 '라벨 기준'으로 판단해 주세요.
  - 설계(정답 인용)가 맞으면 → 최종 '사용'  (적지 않으면 학습에서 빠져요)
  - Sonnet 쪽이 맞거나 애매하면 → 최종 '제외' 또는 비워 둠

판단 기준이 애매한 경우는 메모에 적어 주세요. 기준을 정해서 생성 방법을 고칩니다.
※ 자동 검사(인용 위치, 판정 규칙)는 이미 통과한 사례들이에요.
   사람은 '기계가 못 보는 것'(자연스러움, 더 알맞은 인용, 과학 내용)만 보면 돼요.
※ 다른 AI(GPT 등)에게 사용/제외를 판단하게 하지 마세요. 약관상 학습 데이터 선별에 쓸 수 없어요.
"""
LABEL_RULES = """\
라벨 기준 (정답 인용을 판단하는 기준)

[관계 인용 relation_quote]
  아이가 그 관계(낱말 A - 관계 - 낱말 B)를 맞게 말한 곳. 판서 한 줄 또는 설명 한 부분.
  - 같은 말이 여러 곳에 있으면 가장 나중(뒤)에 한 말 하나. (세 인용 모두 같음, finder 프롬프트 규칙)

[이유 인용 reason_quote]
  기준은 하나: 관계표(시트 3)의 '정답 이유'와 뜻이 같은가.
  - 같은 뜻이면 표현이 달라도 이유로 인정.   예) "숨 쉬는 코에 생기는 병이거든" = "코처럼 숨 쉬는 기관에 생기는 병"
  - 뜻이 다르면, 그럴듯해도 이유가 아님 → 비움.  예) "배가 아프고 설사가 나니까" ≠ "음식물이 지나가는 창자에 생기는 병"
  - 정답 이유와 비슷한 단어만 있고 뜻이 다르면 이유가 아님.
  - '(이유 없어도 맞음)' 관계는 항상 비움.

[틀린 말 인용 wrong_quote]
  그 관계를 반대로, 다른 낱말로, 부정해서 말한 곳.
  - 처음엔 틀리게 말하고 나중에 맞게 고쳐 말하면: 판정은 맞게 말한 것으로 나와요 (뒤에 한 말이 이김).
    반대로 맞게 말한 뒤에 틀리게 말하면 틀림이에요.
  - 관계표에 반대 방향 관계도 정답으로 있으면 그 방향으로 말한 것은 틀린 말이 아님.

["이유를 말 안 함"과 "다른 이유를 말함"]
  둘 다 '이유 없음'(→ 헷갈림)으로 같게 처리해요. 의도된 설계예요.
  AI 학생 입장에서 엉뚱한 이유를 배운 것은 정답 이유를 모르는 것과 같아요.
  둘의 차이는 '함정' 칸(이유를 뺌 / 가짜 이유 / 이유와 비슷한 단어만)에 남아 있어요.

[의도한 오류와 의도하지 않은 오류]
  - 의도한 오류: 목표가 '틀리게'인 관계를 틀리게 말한 것 → 정상
  - 의도하지 않은 오류: 목표가 '맞게'인 관계나 목표에 없는 내용에서 과학적으로 틀린 말 → ④에 X
"""


def _quotes(item: dict) -> str:
    lines = []
    for q in item["label"]["relations"]:
        parts = [f"{name}: \"{q[k]['text']}\"" for k, name in
                 (("relation_quote", "관계"), ("reason_quote", "이유"), ("wrong_quote", "틀린 말")) if q[k]["text"]]
        lines.append(f"{q['relation_id']} → " + (" / ".join(parts) if parts else "(없음)"))
    return "\n".join(lines)


def _cross(item: dict) -> str:
    c = item["crosscheck"]
    if c["agree"]:
        return "일치"
    rels = "\n".join(f"{rid}: {RS.get(s, s)}" for rid, s in (c.get("relations") or {}).items())
    return f"불일치\nSonnet: {ST.get(c['state'], c['state'])}\n{rels or c.get('error', '')}"


def _review(split: str) -> dict:
    path = OUT / f"review_{split}.json"
    data = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    return {"reject": data.get("reject", []), "keep": data.get("keep", []), "notes": data.get("notes", {}),
            "reviewed": data.get("reviewed", []), **{k: v for k, v in data.items()
                                                      if k not in ("reject", "keep", "notes", "reviewed")}}


def make(split: str, sample: float, out: str, seed: int, with_disagree: bool = True) -> None:
    items = [json.loads(line) for line in (OUT / f"crosschecked_{split}.jsonl").open(encoding="utf-8")]
    reviewed = set(_review(split)["reviewed"])
    left = [it for it in items if it["design"]["id"] not in reviewed]
    if sample:
        rng = random.Random(seed)
        picked = set()
        for is_haiku in (False, True):  # Haiku로 만든 줄은 같은 모델이 교차 확인해서 두 배로 뽑음
            agree = [it for it in left if it["crosscheck"]["agree"]
                     and ("haiku" in (it.get("gen_model") or "")) == is_haiku]
            rate = min(1.0, sample * (2 if is_haiku else 1))
            picked |= {it["design"]["id"] for it in rng.sample(agree, round(len(agree) * rate))}
        left = [it for it in left if (not it["crosscheck"]["agree"] and with_disagree) or it["design"]["id"] in picked]
    left.sort(key=lambda it: (it["crosscheck"]["agree"], it["design"]["id"]))  # 불일치 먼저

    wb = Workbook()
    ws = wb.active
    ws.title = "검토"
    ws.append(HEAD)
    for it in left:
        d = it["design"]
        rels = "\n".join(f"{r['id']}: {r['word_a']} -{r['relation']}- {r['word_b']}  → {TG[d['targets'][r['id']]]}"
                         + (f"\n   정답 이유: {r['reason']}" if "이유" not in r["reason"][:3] else "")
                         for r in d["relations"])
        board = "\n".join(s["text"] for s in it["statements"] if s["source"] == "board") or "(없음)"
        speech = "\n\n".join(f"[{s['id']}] {s['text']}" for s in it["statements"] if s["source"] == "speech") or "(없음)"
        ws.append([d["id"], d["lesson_id"], d["question"], ST[d["state"]], d["trap"], rels, board, speech,
                   _quotes(it), _cross(it)] + [""] * 6)
    for i, w in enumerate(WIDTHS, 1):
        ws.column_dimensions[get_column_letter(i)].width = w
    for row in ws.iter_rows():
        for cell in row:
            cell.alignment = Alignment(wrap_text=True, vertical="top")
    for cell in ws[1]:
        cell.font = Font(bold=True)
    yellow, red = PatternFill("solid", fgColor="FFF2CC"), PatternFill("solid", fgColor="F8CBAD")
    first = HEAD.index(CHECKS[0]) + 1
    for r in range(2, ws.max_row + 1):
        for c in range(first, len(HEAD) + 1):
            ws.cell(r, c).fill = yellow
        if ws.cell(r, HEAD.index("교차 확인") + 1).value != "일치":
            ws.cell(r, HEAD.index("교차 확인") + 1).fill = red
    ws.freeze_panes = "B2"
    for title, text in (("검토 방법", GUIDE), ("라벨 기준", LABEL_RULES)):
        g = wb.create_sheet(title)
        for line in text.splitlines():
            g.append([line])
        g.column_dimensions["A"].width = 110
    path = OUT / (out or f"검토표_{split}.xlsx")
    wb.save(path)
    n_dis = sum(not it["crosscheck"]["agree"] for it in left)
    print(f"{len(left)}줄 (교차 확인 불일치 {n_dis}, 일치 {len(left) - n_dis}) → {path}")


def apply(split: str, out: str) -> None:
    ws = load_workbook(OUT / (out or f"검토표_{split}.xlsx"))["검토"]
    head = [c.value for c in ws[1]]
    col = {name: head.index(name) for name in head if name}
    review = _review(split)
    reject, keep, notes, reviewed = (set(review["reject"]), set(review["keep"]), review["notes"],
                                     set(review["reviewed"]))
    empty = 0
    for row in ws.iter_rows(min_row=2, values_only=True):
        rid = row[0]
        if not rid:
            continue
        marks = [str(row[col[h]] or "").strip().upper() for h in CHECKS]
        final = str(row[col["최종 (사용/제외)"]] or "").strip()
        if not any(marks) and not final:
            empty += 1
            continue  # 안 본 줄은 기록하지 않음
        disagree = "교차 확인" in col and str(row[col["교차 확인"]] or "").startswith("불일치")
        reviewed.add(rid)
        reject.discard(rid)
        keep.discard(rid)
        if final == "제외" or (final != "사용" and "X" in marks):
            reject.add(rid)
        elif disagree and final == "사용":
            keep.add(rid)
        if row[col["메모"]]:
            notes[rid] = row[col["메모"]]
    review.update(reject=sorted(reject), keep=sorted(keep), notes=notes, reviewed=sorted(reviewed))
    (OUT / f"review_{split}.json").write_text(json.dumps(review, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"검토 누적 {len(reviewed)}줄 / 제외 {len(reject)} / 불일치에서 살림 {len(keep)} / 메모 {len(notes)}"
          f" / 이 표에서 아직 안 본 줄 {empty} → review_{split}.json")


def main() -> int:
    parser = argparse.ArgumentParser(description="SFT 사람 검토표")
    parser.add_argument("action", choices=["make", "apply"])
    parser.add_argument("--split", choices=["train", "val"], default="train")
    parser.add_argument("--sample", type=float, default=0, help="교차 확인 일치 줄 중 뽑을 비율 (0 = 전부)")
    parser.add_argument("--out", default="", help="검토표 파일 이름 (out/ 안)")
    parser.add_argument("--seed", type=int, default=20261226)
    parser.add_argument("--skip-disagree", action="store_true", help="교차 확인 불일치 줄은 표에 넣지 않음 (학습에서 빠짐)")
    args = parser.parse_args()
    make(args.split, args.sample, args.out, args.seed, not args.skip_disagree) if args.action == "make" else apply(args.split, args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
