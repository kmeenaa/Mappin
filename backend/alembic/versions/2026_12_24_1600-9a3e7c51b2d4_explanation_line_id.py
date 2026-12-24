"""explanation.line_id: 질문받기 답이 판서의 어느 선에 대한 것인지

수업 중 AI 학생이 판서의 선 하나를 물으면(질문받기) 아이의 답을 설명으로 저장합니다.
어느 선에 대한 답인지 기록으로 남깁니다. 판정에는 쓰지 않습니다.

Revision ID: 9a3e7c51b2d4
Revises: 5d2f8a1c9e47
Create Date: 2026-12-24 16:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '9a3e7c51b2d4'
down_revision: Union[str, Sequence[str], None] = '5d2f8a1c9e47'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('explanation', sa.Column('line_id', sa.String(length=50), nullable=True))


def downgrade() -> None:
    op.drop_column('explanation', 'line_id')
