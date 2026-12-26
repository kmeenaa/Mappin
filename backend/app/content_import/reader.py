"""엑셀 파일에서 시트 1~6을 읽어, 칸 이름(한국어)을 영어 필드 이름으로 바꾼 행 목록을 돌려줍니다.

칸은 순서가 아니라 첫 줄의 칸 이름으로 찾습니다. 그래서 기획팀이 칸 순서를 바꾸거나
뒤에 새 칸을 추가해도 괜찮지만, 아래 칸 이름을 바꾸면 백엔드도 같이 고쳐야 합니다.
"""

from dataclasses import dataclass
from pathlib import Path
from typing import Any

from openpyxl import load_workbook

# 탭 이름 → {시트의 칸 이름: 코드에서 쓸 필드 이름}
SHEET_COLUMNS: dict[str, dict[str, str]] = {
    "1 차시": {
        "차시ID": "id",
        "단원명": "unit_name",
        "차시 번호": "lesson_no",
        "차시 제목 (팀용)": "title",
        "오늘의 질문": "today_question",
        "떠올리기 질문 1": "recall_1",
        "떠올리기 질문 2": "recall_2",
        "떠올리기 질문 3": "recall_3",
        "성취기준 코드": "standard_code",
        "참고한 자료와 쪽": "source_ref",
        "작성자": "author",
        "메모": "memo",
    },
    "2 핵심 단어": {
        "차시ID": "lesson_id",
        "핵심 단어 (표준)": "word",
        "다른 표현 (쉼표로 구분)": "aliases",
        "잘못 들릴 수 있는 말 (음성 보정용)": "sound_alikes",
        "헷갈리는 말 (되묻기용)": "confusables",
        "메모": "memo",
    },
    "3 정답 관계": {
        "관계ID": "id",
        "차시ID": "lesson_id",
        "단어 A": "word_a",
        "단어 B": "word_b",
        "관계": "relation_text",
        "이유": "reason_text",
        "선 위의 말 예시": "line_label_example",
    },
    "4 문항": {
        "문항ID": "id",
        "차시ID": "lesson_id",
        "지문": "prompt",
        "정답": "answer",
        "정답 이유": "answer_reason",
        "필요한 관계 (관계ID)": "relation_ids",
        "문항 유형": "qtype",
        "선택지 1": "choice_1",
        "선택지 2": "choice_2",
        "선택지 3": "choice_3",
        "선택지 4": "choice_4",
        "힌트 문장": "hint_template",
        "힌트가 짚을 단어": "hint_keyword",
        "용도": "purpose",
        "힌트 문장 2": "concept_explanation",
        "이유 필요": "reason_needed",
    },
    "5 흔한 오개념": {
        "오개념ID": "id",
        "문항ID": "question_id",
        "아이들이 자주 하는 틀린 생각": "belief",
        "AI 학생의 틀린 답": "wrong_answer",
        "AI 학생이 말할 틀린 이유": "wrong_reason",
        "메모": "memo",
    },
    "6 고정 문장": {
        "화자": "speaker",
        "상황": "situation",
        "단계": "step",
        "문장": "text",
        "끼워 넣는 값": "slot_desc",
        "PRD": "prd_ref",
    },
}


# 없어도 되는 칸. 없으면 모든 줄에서 빈 값으로 읽습니다.
# - 힌트 문장 2: 힌트 2단계(개념 설명). 기획팀이 채우는 중이라 없는 시트도 있음
# - 이유 필요: 관계만 말해도 맞음으로 할 문항에 X. 비어 있으면 이유까지 물음
# - 헷갈리는 말: 기획팀이 2026-12-23 시트에서 뺀 칸. 예전 시트도 읽히게 남겨 둠 (쓰는 곳 없음)
OPTIONAL_COLUMNS: dict[str, set[str]] = {
    "2 핵심 단어": {"헷갈리는 말 (되묻기용)"},
    "4 문항": {"힌트 문장 2", "이유 필요"},
}

# 같은 칸의 다른 이름. 위 칸 이름이 첫 줄에 없으면 이 이름들을 차례로 찾습니다.
COLUMN_ALIASES: dict[str, dict[str, tuple[str, ...]]] = {
    "4 문항": {"힌트 문장 2": ("힌트 문장 2 (추가)", "개념 설명")},
}


class SheetFormatError(Exception):
    """탭이나 칸이 없어서 읽을 수 없을 때. 메시지는 기획팀이 읽을 수 있게 한국어로 씁니다."""


@dataclass
class Row:
    sheet: str
    row_no: int  # 엑셀에서 보이는 행 번호 (첫 줄이 1)
    values: dict[str, Any]

    def where(self) -> str:
        return f"[{self.sheet}] {self.row_no}행"


def _norm_header(value: Any) -> str:
    return " ".join(str(value).split()) if value is not None else ""


def _clean(value: Any) -> Any:
    """빈 문자열은 None으로, 문자열은 앞뒤 공백 제거."""
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


def read_workbook(path: str | Path) -> dict[str, list[Row]]:
    wb = load_workbook(path, read_only=True, data_only=True)
    missing_sheets = [name for name in SHEET_COLUMNS if name not in wb.sheetnames]
    if missing_sheets:
        raise SheetFormatError(
            "엑셀에 이 탭이 없습니다: "
            + ", ".join(missing_sheets)
            + f"\n  (파일에 있는 탭: {', '.join(wb.sheetnames)})"
        )

    result: dict[str, list[Row]] = {}
    for sheet_name, columns in SHEET_COLUMNS.items():
        ws = wb[sheet_name]
        rows = ws.iter_rows(values_only=True)
        header = next(rows, None) or ()
        header_index = {_norm_header(h): i for i, h in enumerate(header) if h is not None}
        for col, aliases in COLUMN_ALIASES.get(sheet_name, {}).items():
            if col not in header_index:
                found = next((a for a in aliases if a in header_index), None)
                if found is not None:
                    header_index[col] = header_index[found]

        optional = OPTIONAL_COLUMNS.get(sheet_name, set())
        missing_cols = [col for col in columns if col not in header_index and col not in optional]
        if missing_cols:
            raise SheetFormatError(
                f"[{sheet_name}] 탭 첫 줄에 이 칸이 없습니다: {', '.join(missing_cols)}"
                "\n  칸 이름을 바꿨다면 백엔드 담당에게 알려 주세요."
            )

        parsed: list[Row] = []
        for row_no, cells in enumerate(rows, start=2):
            values = {
                field: _clean(cells[header_index[col]]) if header_index.get(col, len(cells)) < len(cells) else None
                for col, field in columns.items()
            }
            if all(v is None for v in values.values()):
                continue  # 빈 줄
            parsed.append(Row(sheet_name, row_no, values))
        result[sheet_name] = parsed

    wb.close()
    return result
