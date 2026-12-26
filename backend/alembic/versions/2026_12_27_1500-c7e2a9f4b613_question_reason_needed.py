"""question reason_needed: 관계만 말해도 맞음으로 하는 문항

- 시트 4의 '이유 필요' 칸을 담을 question.reason_needed 칸을 만듭니다.
  이미 있는 문항은 모두 true라서, 시트를 다시 넣기 전에는 판정이 달라지지 않습니다.

Revision ID: c7e2a9f4b613
Revises: 4d1cb447a9eb
Create Date: 2026-12-27 15:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c7e2a9f4b613'
down_revision: Union[str, Sequence[str], None] = '4d1cb447a9eb'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('question', sa.Column('reason_needed', sa.Boolean(), server_default=sa.text('true'), nullable=False))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('question', 'reason_needed')
