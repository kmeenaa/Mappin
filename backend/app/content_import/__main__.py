"""콘텐츠 시트(엑셀)를 검사하고 DB에 넣습니다.

  python -m app.content_import 시트.xlsx --dry-run   검사만 (DB 접속 없음, .env 필요 없음)
  python -m app.content_import 시트.xlsx             검사 후 오류가 없으면 .env의 DB에 넣기
"""

import argparse
import sys

from app.content_import.reader import SheetFormatError, read_workbook
from app.content_import.validate import ValidationResult, validate
from app.models.enums import QuestionPurpose

TABLE_LABELS = {
    "lesson": "차시",
    "keyword": "핵심 단어",
    "relation": "정답 관계",
    "question": "문항",
    "question_relation": "문항-관계 연결",
    "misconception": "흔한 오개념",
    "fixed_line": "고정 문장",
}


def _print_issues(result: ValidationResult) -> None:
    for title, issues in (("오류", result.errors), ("확인 필요", result.warnings)):
        if not issues:
            continue
        print(f"\n{title} {len(issues)}건")
        for issue in issues:
            print(f"  - {issue.where} {issue.message}")


def _print_summary(result: ValidationResult) -> None:
    b = result.bundle
    basic = sum(1 for q in b.questions if q["purpose"] == QuestionPurpose.BASIC)
    print(
        f"\n읽은 내용: 차시 {len(b.lessons)}, 핵심 단어 {len(b.keywords)}, 정답 관계 {len(b.relations)}, "
        f"문항 {len(b.questions)} (기본 문제 {basic}), 흔한 오개념 {len(b.misconceptions)}, 고정 문장 {len(b.fixed_lines)}"
    )
    if b.skipped_lessons:
        print(f"작성 예시라 건너뛴 차시: {', '.join(b.skipped_lessons)}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.content_import", description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("xlsx", help="콘텐츠 시트에서 내려받은 .xlsx 파일")
    parser.add_argument("--dry-run", action="store_true", help="검사만 하고 DB에는 넣지 않습니다")
    args = parser.parse_args(argv)

    try:
        sheets = read_workbook(args.xlsx)
    except FileNotFoundError:
        print(f"파일을 찾을 수 없습니다: {args.xlsx}")
        return 2
    except SheetFormatError as e:
        print(f"시트 형식 오류: {e}")
        return 2

    result = validate(sheets)
    _print_summary(result)
    _print_issues(result)

    if result.errors:
        print("\n오류가 있어서 DB에 넣지 않았습니다. 시트를 고친 뒤 다시 실행해 주세요.")
        return 1
    if args.dry_run:
        print("\n검사 통과. (--dry-run이라 DB에는 넣지 않았습니다)")
        return 0

    # DB가 필요할 때만 불러옵니다 (--dry-run은 .env 없이도 돌아가게).
    from app.content_import.writer import write_bundle
    from app.db import get_sessionmaker

    with get_sessionmaker()() as session, session.begin():
        report = write_bundle(session, result.bundle)

    print("\nDB에 넣었습니다.")
    for table, r in report.tables.items():
        if table == "question_relation":
            # 시트에 있는 문항의 연결은 매번 지우고 다시 만듭니다.
            print(f"  {TABLE_LABELS[table]}: 다시 만듦 {r.inserted}")
            continue
        line = f"  {TABLE_LABELS[table]}: 추가 {r.inserted}, 덮어씀 {r.updated}, 삭제 {r.deleted}"
        if r.kept:
            line += f" (수업·쪽지시험 기록이 있어 남겨 둔 것: {', '.join(r.kept)})"
        print(line)
    return 0


if __name__ == "__main__":
    sys.exit(main())
