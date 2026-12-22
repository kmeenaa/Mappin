"""팀 전용 도구. 시연 때 며칠 뒤로 건너뛰어 쪽지시험을 바로 볼 수 있게 합니다."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.common import get_student, student_out
from app.db import get_db
from app.schemas import SkipDays, StudentOut

router = APIRouter(prefix="/dev", tags=["팀 전용"])


@router.post("/students/{student_id}/skip-days", response_model=StudentOut)
def skip_days(student_id: int, body: SkipDays, db: Session = Depends(get_db)) -> StudentOut:
    """이 학생의 '오늘'을 days일 뒤로 옮깁니다. 실제 날짜와 다른 학생에게는 영향이 없습니다."""
    student = get_student(db, student_id)
    student.day_offset += body.days
    db.commit()
    return student_out(student)
