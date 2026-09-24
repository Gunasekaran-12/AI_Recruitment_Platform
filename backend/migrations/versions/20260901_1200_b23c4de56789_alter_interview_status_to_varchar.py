"""alter interview columns to varchar
Revision ID: b23c4de56789
Revises: a12b3cd45678
Create Date: 2026-09-01 12:00:00.000000+00:00
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = 'b23c4de56789'
down_revision: Union[str, Sequence[str], None] = 'a12b3cd45678'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    op.alter_column('interviews', 'interview_status',
               existing_type=sa.String(length=50),
               type_=sa.String(length=50),
               nullable=False,
               server_default='SCHEDULED')
    op.alter_column('interviews', 'interview_round',
               existing_type=sa.String(length=50),
               type_=sa.String(length=50),
               nullable=False,
               server_default='TECHNICAL')
    op.alter_column('interviews', 'interview_type',
               existing_type=sa.String(length=50),
               type_=sa.String(length=50),
               nullable=False,
               server_default='VIDEO')

def downgrade() -> None:
    pass
