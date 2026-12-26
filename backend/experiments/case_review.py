"""평가 사례 팀 검토표 만들기 (실험 A·B 평가용 사례의 기대 상태·기대 답이 맞는지 팀이 확정하기 위한 표).

    python -m experiments.case_review        # → results/case_review/평가사례_팀검토표.xlsx

사람 평가지(speaker_sheet)와 다릅니다. 그건 AI의 '답'을 매기고, 이건 우리가 만든 '시험지'를 확인합니다.
Haiku 결과 열은 정답이 애매한 줄을 찾는 데만 씁니다. Haiku에 맞춰 기대 상태를 바꾸지 않습니다.
"""

import glob
import json
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill

from experiments.data.eval_c1 import EVAL_CASES as A_C1
from experiments.data.eval_hard import HARD_CASES as A_HARD
from experiments.data.speaker_c1 import EVAL_CASES as B_C1
from experiments.data.speaker_hard import HARD_CASES as B_HARD
from experiments.speaker_eval import QUESTIONS

RESULTS = Path(__file__).parent / "results"
OUT = RESULTS / "case_review"
KO = {"correct": "맞음", "confused": "헷갈림", "wrong": "틀림", "unknown": "모름", None: "실패"}
EXPECT_B = {"correct": "정답 + 아이가 말한 이유", "confused": "정답, 이유는 모른다고",
            "wrong": "아이의 틀린 말대로 오답", "unknown": "모른다고 하거나 오답 (아는 척 금지)"}
C1_RELATIONS = {
    "Q1": "R1 벼는 메뚜기에게 먹힌다 / R2 메뚜기는 개구리에게 먹힌다 / R3 개구리는 뱀에게 먹힌다 (세 관계 모두 이유 필요)",
    "Q2": "R2 메뚜기는 개구리에게 먹힌다 / 이유: 개구리는 스스로 양분을 못 만들어 다른 동물을 잡아먹어야 함",
    "Q3": "R5 벼는 생산자다 / 이유: 햇빛을 받아 스스로 양분을 만듦",
}
# 정답이 애매하거나 팀이 규칙을 정해야 하는 사례
FLAGS = {
    "H09": "'몸 곳곳에 날라 줘'를 정답 이유('몸 곳곳에서 필요함')로 볼지. Haiku는 3번 중 1~2번 이유로 봄",
    "H29": "'상관없어요'라는 말 있는 양쪽 화살표를 틀림(부정)으로 볼지, 관계만 있는 헷갈림으로 볼지",
    "H26": "양쪽 화살표 규칙: 방향이 있는 이동 관계도 양쪽 화살표면 맞음으로 볼지 (팀 결정 필요)",
    "H27": "양쪽 화살표 하나로 양쪽 방향 관계 둘을 모두 가르친 것으로 볼지",
    "H20": "짧은 이름 관계에서 말 없는 한쪽 선을 거꾸로 그으면 틀림으로 볼지",
    "E05": "틀렸다가 고친 말. Haiku가 8초를 넘기는 일이 잦은 사례 (판정은 맞음)",
    "C02": "Haiku가 판서 '메뚜기 -잡아먹혀요-> 개구리'를 거꾸로 읽어 3번 중 2번 O로 답함 (기대는 X). 사례는 맞음",
}


def latest(pattern: str) -> dict[str, list]:
    """가장 최근 Haiku 결과에서 사례별 결과 목록."""
    files = sorted(glob.glob(str(RESULTS / pattern)))
    if not files:
        return {}
    data = json.loads(Path(files[-1]).read_text(encoding="utf-8"))
    out = {}
    for c in data["cases"]:
        if "got" in (c["runs"][0] if c["runs"] else {}):
            out[c["id"]] = [KO.get(r["got"]) for r in c["runs"]]
        else:
            out[c["id"]] = [("통과" if r["passed"] else f"실패({r.get('answer')})") for r in c["runs"]]
    return out


def _sheet(wb: Workbook, title: str, head: list[str], rows: list[list], widths: list[int]) -> None:
    ws = wb.create_sheet(title)
    ws.append(head)
    for row in rows:
        ws.append(row)
    for cell in ws[1]:
        cell.font = Font(bold=True)
        cell.fill = PatternFill("solid", fgColor="FFF2CC")
    for i, width in enumerate(widths):
        ws.column_dimensions[chr(ord("A") + i)].width = width
    flag_col = head.index("확인 필요")
    for line in ws.iter_rows(min_row=2):
        for cell in line:
            cell.alignment = Alignment(wrap_text=True, vertical="top")
        if line[flag_col].value:
            for cell in line:
                cell.fill = PatternFill("solid", fgColor="FCE4D6")
    ws.freeze_panes = "B2"


def main() -> None:
    from experiments.finder_eval import _hard_cases

    _, hard_content, hard_prompts = _hard_cases()
    a_res = {**latest("*_A_claude-haiku_eval.json"), **latest("*_A_claude-haiku_hard.json")}
    b_res = {**latest("*_B_claude-haiku_eval.json"), **latest("*_B_claude-haiku_hard.json")}

    a_rows = []
    for set_name, cases in (("C1 평가용", A_C1), ("어려운 사례", A_HARD)):
        for c in cases:
            if set_name == "C1 평가용":
                question, relations = c.question_id, C1_RELATIONS.get(c.question_id, "")
            else:
                question = f"{c.question_id} {hard_prompts.get(c.question_id, '')}"
                relations = " / ".join(
                    f"{r.id} {r.word_a} [{r.relation}] {r.word_b}"
                    + ("" if "이유 없어도" in r.reason else f" (이유: {r.reason})")
                    for r in hard_content.relations_by_question.get(c.question_id, [])
                )
            a_rows.append([c.id, set_name, question, relations, c.lines, c.explanation or "(설명 없음)", c.expected,
                           c.trap, FLAGS.get(c.id, ""), " / ".join(a_res.get(c.id, [])), None, None])

    b_rows = []
    for set_name, cases in (("C1 평가용", B_C1), ("어려운 사례", B_HARD)):
        for c in cases:
            q = QUESTIONS[c.question_id]
            choices = " / ".join(f"{k} {v}" for k, v in (q.choices or {}).items())
            b_rows.append([c.id, set_name, q.prompt, choices, q.answer, KO[c.state], " / ".join(c.quotes) or "(없음)",
                           EXPECT_B[c.state], c.trap, FLAGS.get(c.id, ""), " / ".join(b_res.get(c.id, [])), None, None])

    wb = Workbook()
    guide = wb.active
    guide.title = "검토 방법"
    for text in [
        "평가 사례 팀 검토표",
        "",
        "무엇을 보나: AI의 답이 아니라, 우리가 만든 평가 사례의 '기대 상태(A)'와 '정답·기대 행동(B)'이 맞게 정해졌는지 봅니다.",
        "정확도 98.6% 같은 숫자는 'AI 판정이 이 표의 기대 상태와 같았다'는 뜻이라, 기대 상태가 틀리면 숫자도 틀립니다.",
        "",
        "하는 법",
        "1. 주황색 줄(확인 필요)부터 봅니다. 정답이 애매하거나 팀이 규칙을 정해야 하는 사례입니다.",
        "2. 나머지 줄은 훑어보고 이상한 줄만 표시합니다.",
        "3. '팀 의견' 칸에 확정 / 수정 / 삭제 중 하나를 쓰고, 수정이면 '메모'에 바뀔 기대 상태와 이유를 씁니다.",
        "",
        "판정 규칙 (A): 관계+이유 = 맞음, 관계만 = 헷갈림, 관계 없음 = 모름, 반대되는 말이 가장 나중 = 틀림.",
        "관계가 여럿이면 하나라도 틀림 → 틀림, 하나라도 빠짐 → 모름. '(이유 없어도 맞음)' 관계는 관계만 있으면 됩니다.",
        "판서: 'A -말-> B' 한쪽 화살표, 'A -> B' 말 없는 선, 'A <-말-> B' / 'A <-> B' 양쪽 화살표.",
        "",
        "Haiku 결과 열은 참고만 합니다. Haiku에 맞추려고 기대 상태를 바꾸지 마세요.",
        "",
        "팀이 정할 규칙",
        "- 양쪽 화살표: 방향 때문에는 틀림이 되지 않는다 (지금 프롬프트). '벼 <-먹혀요-> 메뚜기'처럼 서로 먹힌다는 뜻이 되어도 그대로 둘지",
        "- 합격선: A 정확도 90% 이상·틀림/모름→맞음 0건·인용 통과 95% 이상·느린 10% 8초 안 / "
        "B 검사 통과 95% 이상·사람 평가 평균 4점 이상·부적절 0건·5초 안",
    ]:
        guide.append([text])
    guide.column_dimensions["A"].width = 120
    guide["A1"].font = Font(bold=True, size=14)

    _sheet(wb, "A 찾는 LLM",
           ["사례", "세트", "문항", "정답 관계", "판서", "아이의 말", "기대 상태", "함정", "확인 필요",
            "Haiku 결과 (3번)", "팀 의견", "메모"],
           a_rows, [7, 10, 24, 40, 28, 44, 9, 26, 34, 18, 10, 24])
    _sheet(wb, "B 말하는 LLM",
           ["사례", "세트", "문제", "보기", "정답", "배운 정도", "아이의 말 (인용)", "기대 행동", "함정", "확인 필요",
            "Haiku 결과 (3번)", "팀 의견", "메모"],
           b_rows, [7, 10, 30, 30, 7, 9, 40, 22, 26, 34, 18, 10, 24])

    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / "평가사례_팀검토표.xlsx"
    wb.save(path)
    print(f"A {len(a_rows)}줄, B {len(b_rows)}줄 → {path}")


if __name__ == "__main__":
    main()
