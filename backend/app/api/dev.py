"""팀 전용 도구. 시연 때 며칠 뒤로 건너뛰어 쪽지시험을 바로 볼 수 있게 합니다."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.account import own_child
from app.api.children import children_out
from app.api.common import get_student, student_out
from app.db import get_db
from app.models import Student
from app.schemas import ChildOut, DevCharacters, SkipDays, StudentOut

router = APIRouter(prefix="/dev", tags=["팀 전용"])


@router.post("/students/{student_id}/skip-days", response_model=StudentOut)
def skip_days(student_id: int, body: SkipDays, db: Session = Depends(get_db)) -> StudentOut:
    """이 학생의 '오늘'을 days일 뒤로 옮깁니다. 실제 날짜와 다른 학생에게는 영향이 없습니다."""
    student = get_student(db, student_id)
    student.day_offset += body.days
    db.commit()
    return student_out(student)


@router.put("/children/{child_id}/characters", response_model=ChildOut)
def set_characters(body: DevCharacters, child: Student = Depends(own_child), db: Session = Depends(get_db)) -> ChildOut:
    """선생님 모습과 AI 학생을 바로 바꿉니다. 화면의 개발자 모드가 씁니다."""
    if body.teacher is not None:
        child.teacher = body.teacher
    if "pet" in body.model_fields_set:
        child.pet_animal, child.pet_name = (body.pet.animal, body.pet.name) if body.pet else (None, None)
    db.commit()
    return children_out(db, [child])[0]
