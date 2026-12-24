"""basic question round 0, question concept explanation

- 수업 날 기본 문제를 '0회차 시험'으로 다룹니다. 수업 당일(0일 뒤), 3문항, 망각 없음.
- 힌트 2단계(개념 설명)를 담을 question.concept_explanation 칸을 만듭니다.

Revision ID: 8c41d0e5a7b2
Revises: 3b7e9c2a4d10
Create Date: 2026-12-23 15:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '8c41d0e5a7b2'
down_revision: Union[str, Sequence[str], None] = '3b7e9c2a4d10'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('question', sa.Column('concept_explanation', sa.Text(), nullable=True))
    op.execute(
        "INSERT INTO quiz_round_config (round_no, day_after, question_count, forget_rate) "
        "VALUES (0, 0, 3, 0) ON CONFLICT (round_no) DO NOTHING"
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.execute("DELETE FROM quiz WHERE round_no = 0")
    op.execute("DELETE FROM quiz_round_config WHERE round_no = 0")
    op.drop_column('question', 'concept_explanation')
