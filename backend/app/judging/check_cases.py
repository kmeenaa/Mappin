"""시트 7 검증 사례로 판정 규칙을 확인하는 명령.

    python -m app.judging.check_cases "<내려받은 xlsx 경로>"

DB 없이 엑셀만 읽습니다. 지금은 가짜 찾는 LLM(단어 맞추기)을 씁니다.
기대 상태와 다른 사례가 있으면 관계마다 어떻게 판정됐는지 보여 주고, 끝 코드 1로 끝납니다.
"""

import argparse
import asyncio
import sys

from app.content_import.reader import SheetFormatError, read_workbook
from app.content_import.validate import validate
from app.judging.cases import KOREAN, LessonContent, read_cases, run_cases

STATUS_KO = {"correct": "관계+이유", "no_reason": "이유 없음", "missing": "빠짐", "wrong": "반대되는 말"}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="시트 7 검증 사례로 판정 규칙 확인")
    parser.add_argument("xlsx")
    args = parser.parse_args(argv)
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")

    try:
        result = validate(read_workbook(args.xlsx))
        cases = read_cases(args.xlsx)
    except (SheetFormatError, ValueError, FileNotFoundError) as exc:
        print(f"읽기 실패: {exc}", file=sys.stderr)
        return 1
    if result.errors:
        print("시트 1~6에 오류가 있어 확인할 수 없습니다. 먼저 시트 불러오기 --dry-run으로 고쳐 주세요.")
        return 1

    results = asyncio.run(run_cases(cases, LessonContent.from_bundle(result.bundle)))
    for r in results:
        if r.skipped:
            print(f"  -  {r.case.id} {r.case.question_id}  건너뜀: {r.note}")
            continue
        mark = "통과" if r.ok else "다름"
        print(f"{mark}  {r.case.id} {r.case.question_id}  기대 {KOREAN[r.expected]} / 결과 {KOREAN[r.got]}  ({r.case.method})")
        if not r.ok:
            for rel in r.evaluation.relations:
                quote = rel.wrong_quote or rel.relation_quote
                said = f' "{quote.text}"' if quote else ""
                print(f"        {rel.relation_id}: {STATUS_KO[rel.status]}{said}")

    passed = sum(r.ok for r in results)
    checked = sum(not r.skipped for r in results)
    print(f"\n{checked}개 중 {passed}개 통과" + (f", 건너뜀 {len(results) - checked}개" if checked < len(results) else ""))
    return 0 if passed == checked else 1


if __name__ == "__main__":
    sys.exit(main())
