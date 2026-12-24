"""sheet v2: keyword confusables, drop question leak review

새 시트 양식에 맞춥니다.
- 시트 2에 생긴 '헷갈리는 말 (되묻기용)'을 keyword.confusables에 담습니다.
- 시트 4에서 없어진 '누설 검토 1, 2' 칸을 question에서 뺍니다.

Revision ID: 3b7e9c2a4d10
Revises: f106d217e65d
Create Date: 2026-12-23 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = '3b7e9c2a4d10'
down_revision: Union[str, Sequence[str], None] = 'f106d217e65d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column(
        'keyword',
        sa.Column('confusables', postgresql.ARRAY(sa.Text()), server_default=sa.text("'{}'"), nullable=False),
    )
    op.drop_column('question', 'leak_review_1')
    op.drop_column('question', 'leak_review_2')


def downgrade() -> None:
    """Downgrade schema."""
    op.add_column('question', sa.Column('leak_review_2', sa.Boolean(), server_default=sa.text('false'), nullable=False))
    op.add_column('question', sa.Column('leak_review_1', sa.Boolean(), server_default=sa.text('false'), nullable=False))
    op.drop_column('keyword', 'confusables')
