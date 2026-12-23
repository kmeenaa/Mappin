"""forget rules by missed rounds, skipped quiz status, schedule every round

PRD 3-7 '얼마나 잊어버리는지':
- 망각률을 회차 하나에 숫자 하나가 아니라 '몇 회차인지 + 앞에서 건너뛴 회차'로 찾습니다 (forget_rule).
  그래서 quiz_round_config.forget_rate는 지웁니다.
- 쪽지시험을 건너뛸 수 있게 quiz.status에 'skipped'를 더합니다.
- 수업을 끝낼 때 모든 회차를 한꺼번에 예약하도록 바뀌어서, 이미 끝난 수업에도 빠진 회차를 만들어 둡니다.

Revision ID: 5d2f8a1c9e47
Revises: 8c41d0e5a7b2
Create Date: 2026-12-24 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '5d2f8a1c9e47'
down_revision: Union[str, Sequence[str], None] = '8c41d0e5a7b2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# (회차, 앞에서 건너뛴 회차, 망각률). PRD 3-7 표의 가안 숫자.
FORGET_RULES = [
    (1, "", "0.300"),     # 1일째
    (2, "", "0.200"),     # 7일째, 1일째를 봄
    (2, "1", "0.500"),    # 7일째, 1일째를 건너뜀
    (3, "", "0.100"),     # 30일째, 세 번 다 봄
    (3, "2", "0.400"),    # 30일째, 7일째만 건너뜀
    (3, "1", "0.400"),    # 30일째, 1일째만 건너뜀
    (3, "1,2", "0.700"),  # 30일째에 처음 봄
]


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'forget_rule',
        sa.Column('round_no', sa.SmallInteger(), nullable=False),
        sa.Column('missed_rounds', sa.Text(), server_default='', nullable=False),
        sa.Column('rate', sa.Numeric(4, 3), nullable=False),
        sa.ForeignKeyConstraint(['round_no'], ['quiz_round_config.round_no'],
                                name=op.f('fk_forget_rule_round_no_quiz_round_config')),
        sa.PrimaryKeyConstraint('round_no', 'missed_rounds', name=op.f('pk_forget_rule')),
    )
    op.bulk_insert(
        sa.table('forget_rule', sa.column('round_no', sa.SmallInteger()), sa.column('missed_rounds', sa.Text()),
                 sa.column('rate', sa.Numeric(4, 3))),
        [{"round_no": r, "missed_rounds": m, "rate": rate} for r, m, rate in FORGET_RULES],
    )
    op.drop_column('quiz_round_config', 'forget_rate')

    op.drop_constraint(op.f('ck_quiz_quiz_status'), 'quiz', type_='check')
    op.create_check_constraint(op.f('ck_quiz_quiz_status'), 'quiz',
                               "status IN ('scheduled', 'in_progress', 'done', 'skipped')")

    # 이미 끝난 수업에 빠진 회차(7일·30일)를 만들어 둡니다. 날짜는 1회차 날짜에서 수업한 날을 거꾸로 셉니다.
    op.execute(
        "INSERT INTO quiz (session_id, round_no, due_date, status) "
        "SELECT q1.session_id, c.round_no, q1.due_date - c1.day_after + c.day_after, 'scheduled' "
        "FROM quiz q1 "
        "JOIN quiz_round_config c1 ON c1.round_no = q1.round_no "
        "JOIN quiz_round_config c ON c.round_no > q1.round_no "
        "WHERE q1.round_no = 1 "
        "ON CONFLICT (session_id, round_no) DO NOTHING"
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.execute("UPDATE quiz SET status = 'scheduled' WHERE status = 'skipped'")
    op.drop_constraint(op.f('ck_quiz_quiz_status'), 'quiz', type_='check')
    op.create_check_constraint(op.f('ck_quiz_quiz_status'), 'quiz', "status IN ('scheduled', 'in_progress', 'done')")
    op.add_column('quiz_round_config',
                  sa.Column('forget_rate', sa.Numeric(4, 3), server_default=sa.text('0'), nullable=False))
    op.drop_table('forget_rule')
