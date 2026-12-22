"""서버의 '오늘'. 쪽지시험 날짜는 모두 이 날짜를 기준으로 계산합니다.

학생마다 '오늘' = 한국 날짜 + day_offset일 입니다. 팀 시연 때 날짜 건너뛰기로 day_offset을 늘립니다.
"""

from datetime import date, datetime, timedelta, timezone

# 한국은 서머타임이 없어서 +9시간 고정으로 충분합니다.
KST = timezone(timedelta(hours=9), name="KST")


def now_kst() -> datetime:
    return datetime.now(KST)


def today_for(day_offset: int) -> date:
    return now_kst().date() + timedelta(days=day_offset)
