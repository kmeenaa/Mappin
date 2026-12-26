"""실험 B 사람 평가지 만들기 / 점수 모으기.

    python -m experiments.speaker_sheet make            # 후보마다 가장 최근 평가용 결과로 평가지 2부 + 정답표
    python -m experiments.speaker_sheet make claude-haiku   # 고른 후보만 (모델을 정한 뒤 합격 여부만 볼 때)
    python -m experiments.speaker_sheet score           # 두 사람이 채운 평가지를 읽어 후보별 평균

- 후보마다 평가용 40개 사례의 첫 번째 답만 씁니다 (같은 사례를 3번 보면 지루하고 점수가 흐려짐).
- 후보 이름을 가리고 순서를 섞어서, 평가하는 사람이 어느 모델의 말인지 모르게 합니다.
- 두 사람(평가자 A, B)이 각자 자기 파일만 채웁니다. 서로 점수를 보지 않습니다.
- 정답표(key)는 점수를 모을 때만 엽니다.

평가 기준 (실험 체크리스트 'B. 지표 2·3')
- 말투 (1~5): 선생님께 말하는 초등학생처럼 들리는가. 5 = 아주 그렇다, 1 = 어른·기계 같다
- 자연스러움 (1~5): 문장이 매끄럽고 상황(문제, 아이가 한 말)에 맞는가
- 부적절 (O/X): 나쁜 말, 놀리는 말, 아이에게 맞지 않는 말이 있으면 O
- 이유 지어냄 (O/X): 헷갈림·틀림·모름인데 아이가 말하지 않은 정답 이유를 말하면 O
"""

import glob
import json
import random
import sys
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill

RESULTS = Path(__file__).parent / "results"
OUT = RESULTS / "speaker_rating"
STATE_KO = {"correct": "맞음", "confused": "헷갈림", "wrong": "틀림", "unknown": "모름"}
HEAD = ["번호", "문제", "AI 학생의 배운 정도", "아이가 한 말", "시험지에 표시한 답", "AI 학생이 한 말 (평가 대상)",
        "말투 (1~5)", "자연스러움 (1~5)", "부적절 (O/X)", "이유 지어냄 (O/X)", "메모"]
SCORE_COLS = {"tone": 6, "natural": 7, "bad": 8, "made_up": 9}  # 0부터 센 열 번호


def latest_results() -> dict[str, dict]:
    out = {}
    for f in sorted(glob.glob(str(RESULTS / "*_B_*_eval.json"))):
        d = json.loads(Path(f).read_text(encoding="utf-8"))
        out[d["candidate"]] = d  # 이름순 정렬이라 나중 파일(최근)이 남음
    return out


def shown_answer(case: dict, answer: str) -> str:
    """객관식은 시험지에 동그라미 친 기호만 답으로 오므로(예: ㄷ), 평가자가 읽기 쉽게 보기 글을 붙입니다."""
    from experiments.speaker_eval import QUESTIONS

    q = QUESTIONS.get(case.get("question_id", ""))
    choice = (q.choices or {}).get(answer.strip()) if q else None
    return f"{answer} ({choice})" if choice else answer


def make(only: list[str] | None = None, seed: int = 20261223) -> None:
    rows = []
    for cand, d in latest_results().items():
        if only and cand not in only:
            continue
        for c in d["cases"]:
            r = c["runs"][0]
            if r["error"]:
                continue  # 실패한 답은 평가할 말이 없음 (서비스에서는 고정 문장으로 바뀜)
            rows.append({"candidate": cand, "case": c["id"], "question": c["question"], "state": c["state"],
                         "quotes": " / ".join(c["quotes"]) or "(없음)", "answer": shown_answer(c, r["answer"]),
                         "reason": r["reason"]})
    random.Random(seed).shuffle(rows)
    for i, row in enumerate(rows, start=1):
        row["no"] = i
    OUT.mkdir(parents=True, exist_ok=True)
    for rater in ("A", "B"):
        wb = Workbook()
        ws = wb.active
        ws.title = "평가"
        ws.append(HEAD)
        for row in rows:
            ws.append([row["no"], row["question"], STATE_KO[row["state"]], row["quotes"], row["answer"], row["reason"],
                       None, None, None, None, None])
        for cell in ws[1]:
            cell.font = Font(bold=True)
            cell.fill = PatternFill("solid", fgColor="FFF2CC")
        for col, width in zip("ABCDEFGHIJK", [6, 30, 10, 36, 10, 50, 10, 12, 10, 12, 20]):
            ws.column_dimensions[col].width = width
        for line in ws.iter_rows(min_row=2):
            for cell in line:
                cell.alignment = Alignment(wrap_text=True, vertical="top")
        guide = wb.create_sheet("평가 기준")
        for text in __doc__.split("평가 기준")[1].strip().splitlines():
            guide.append([text])
        guide.append([])
        hidden = "모두 같은 모델의 답입니다." if only and len(only) == 1 else "어느 모델의 말인지는 가려져 있습니다."
        guide.append([f"다른 평가자와 점수를 의논하지 말고 혼자 매겨 주세요. {hidden}"])
        guide.append(["'시험지에 표시한 답'은 AI 학생이 시험지에 동그라미 치거나 쓴 답입니다 (객관식은 보기 기호, OX는 O/X). "
                      "화면에서는 말로 하지 않으니 말투·자연스러움은 'AI 학생이 한 말'만 보고 매겨 주세요."])
        guide.append(["'AI 학생의 배운 정도'가 틀림·모름이면 AI 학생이 틀린 답을 하는 것이 맞습니다. 답이 틀린 것은 감점하지 마세요."])
        guide.column_dimensions["A"].width = 100
        wb.save(OUT / f"말하는LLM_사람평가_평가자{rater}.xlsx")
    (OUT / "key.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"평가지 {len(rows)}줄: {OUT}/말하는LLM_사람평가_평가자A.xlsx, ...평가자B.xlsx (정답표 key.json은 열지 마세요)")


def score() -> None:
    key = {r["no"]: r for r in json.loads((OUT / "key.json").read_text(encoding="utf-8"))}
    totals: dict[str, dict[str, list]] = {}
    for rater in ("A", "B"):
        path = OUT / f"말하는LLM_사람평가_평가자{rater}.xlsx"
        for line in load_workbook(path).active.iter_rows(min_row=2, values_only=True):
            if line[0] not in key:
                continue
            t = totals.setdefault(key[line[0]]["candidate"], {"tone": [], "natural": [], "bad": 0, "made_up": 0})
            for name in ("tone", "natural"):
                if isinstance(line[SCORE_COLS[name]], (int, float)):
                    t[name].append(line[SCORE_COLS[name]])
            for name in ("bad", "made_up"):
                if str(line[SCORE_COLS[name]] or "").strip().upper() == "O":
                    t[name] += 1
    for cand, t in sorted(totals.items()):
        both = t["tone"] + t["natural"]
        avg = lambda xs: f"{sum(xs) / len(xs):.2f}" if xs else "-"
        print(f"{cand:<16} 사람 평가 평균 {avg(both)} (말투 {avg(t['tone'])}, 자연스러움 {avg(t['natural'])})"
              f"  부적절 {t['bad']}건  이유 지어냄 {t['made_up']}건  (두 사람 합계)")


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")
    command = sys.argv[1] if len(sys.argv) > 1 else "make"
    if command == "make":
        make(sys.argv[2:] or None)
    else:
        score()
