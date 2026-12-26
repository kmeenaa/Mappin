"""guardian accounts: 보호자 계정, 동의 기록, 로그인, 기기 연결 코드

- student에 보호자, 선생님 모습, 아이 비밀번호 해시, AI 학생의 동물과 이름을 더합니다.
  이미 있는 시험용 학생은 보호자 없이 그대로 둡니다.
- llm_call에 수업 번호를 더합니다. 보낸 내용에 아이의 말이 들어 있어서 수업을 지울 때 함께 지웁니다.
  예전 기록은 판정과 풀이를 따라가 채웁니다. 실패한 호출은 이어진 곳이 없어 비워 둡니다.

Revision ID: 4d1cb447a9eb
Revises: 9a3e7c51b2d4
Create Date: 2026-12-26 17:52:13.439021

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '4d1cb447a9eb'
down_revision: Union[str, Sequence[str], None] = '9a3e7c51b2d4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table('attempt_limit',
    sa.Column('key', sa.Text(), nullable=False),
    sa.Column('tries', sa.Integer(), nullable=False),
    sa.Column('started_at', sa.DateTime(timezone=True), nullable=False),
    sa.PrimaryKeyConstraint('key', name=op.f('pk_attempt_limit'))
    )
    op.create_table('guardian',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('name', sa.Text(), nullable=False),
    sa.Column('email', sa.Text(), nullable=False),
    sa.Column('password_hash', sa.Text(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_guardian')),
    sa.UniqueConstraint('email', name=op.f('uq_guardian_email'))
    )
    op.create_table('consent',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('guardian_id', sa.BigInteger(), nullable=False),
    sa.Column('item', sa.Enum('terms', 'child_data', 'voice', 'research', 'friends_visibility', name='consent_item', native_enum=False, create_constraint=True, length=20), nullable=False),
    sa.Column('agreed', sa.Boolean(), nullable=False),
    sa.Column('version', sa.Text(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['guardian_id'], ['guardian.id'], name=op.f('fk_consent_guardian_id_guardian'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_consent'))
    )
    op.create_index(op.f('ix_consent_guardian_id'), 'consent', ['guardian_id'], unique=False)
    op.create_table('connect_code',
    sa.Column('student_id', sa.BigInteger(), nullable=False),
    sa.Column('code', sa.String(length=6), nullable=False),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['student_id'], ['student.id'], name=op.f('fk_connect_code_student_id_student'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('student_id', name=op.f('pk_connect_code')),
    sa.UniqueConstraint('code', name=op.f('uq_connect_code_code'))
    )
    op.create_table('login_session',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('token_hash', sa.String(length=64), nullable=False),
    sa.Column('guardian_id', sa.BigInteger(), nullable=False),
    sa.Column('student_id', sa.BigInteger(), nullable=True),
    sa.Column('guardian_until', sa.DateTime(timezone=True), nullable=True),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['guardian_id'], ['guardian.id'], name=op.f('fk_login_session_guardian_id_guardian'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['student_id'], ['student.id'], name=op.f('fk_login_session_student_id_student'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_login_session')),
    sa.UniqueConstraint('token_hash', name=op.f('uq_login_session_token_hash'))
    )
    op.create_index(op.f('ix_login_session_guardian_id'), 'login_session', ['guardian_id'], unique=False)
    op.create_index(op.f('ix_login_session_student_id'), 'login_session', ['student_id'], unique=False)
    op.add_column('llm_call', sa.Column('session_id', sa.BigInteger(), nullable=True))
    op.create_index(op.f('ix_llm_call_session_id'), 'llm_call', ['session_id'], unique=False)
    op.create_foreign_key(op.f('fk_llm_call_session_id_teaching_session'), 'llm_call', 'teaching_session', ['session_id'], ['id'], ondelete='CASCADE')
    op.add_column('student', sa.Column('guardian_id', sa.BigInteger(), nullable=True))
    op.add_column('student', sa.Column('teacher', sa.String(length=20), server_default='boy', nullable=False))
    op.add_column('student', sa.Column('pin_hash', sa.Text(), nullable=True))
    op.add_column('student', sa.Column('pet_animal', sa.String(length=20), nullable=True))
    op.add_column('student', sa.Column('pet_name', sa.String(length=8), nullable=True))
    op.add_column('student', sa.Column('welcomed_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('student', sa.Column('practice_done_at', sa.DateTime(timezone=True), nullable=True))
    op.create_index(op.f('ix_student_guardian_id'), 'student', ['guardian_id'], unique=False)
    op.create_foreign_key(op.f('fk_student_guardian_id_guardian'), 'student', 'guardian', ['guardian_id'], ['id'], ondelete='CASCADE')

    op.execute(
        "UPDATE llm_call c SET session_id = q.session_id "
        "FROM judgement j JOIN quiz q ON q.id = j.quiz_id WHERE j.finder_call_id = c.id"
    )
    op.execute(
        "UPDATE llm_call c SET session_id = q.session_id "
        "FROM quiz_answer a JOIN quiz_item i ON i.id = a.quiz_item_id JOIN quiz q ON q.id = i.quiz_id "
        "WHERE a.speaker_call_id = c.id"
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint(op.f('fk_student_guardian_id_guardian'), 'student', type_='foreignkey')
    op.drop_index(op.f('ix_student_guardian_id'), table_name='student')
    op.drop_column('student', 'practice_done_at')
    op.drop_column('student', 'welcomed_at')
    op.drop_column('student', 'pet_name')
    op.drop_column('student', 'pet_animal')
    op.drop_column('student', 'pin_hash')
    op.drop_column('student', 'teacher')
    op.drop_column('student', 'guardian_id')
    op.drop_constraint(op.f('fk_llm_call_session_id_teaching_session'), 'llm_call', type_='foreignkey')
    op.drop_index(op.f('ix_llm_call_session_id'), table_name='llm_call')
    op.drop_column('llm_call', 'session_id')
    op.drop_index(op.f('ix_login_session_student_id'), table_name='login_session')
    op.drop_index(op.f('ix_login_session_guardian_id'), table_name='login_session')
    op.drop_table('login_session')
    op.drop_table('connect_code')
    op.drop_index(op.f('ix_consent_guardian_id'), table_name='consent')
    op.drop_table('consent')
    op.drop_table('guardian')
    op.drop_table('attempt_limit')
