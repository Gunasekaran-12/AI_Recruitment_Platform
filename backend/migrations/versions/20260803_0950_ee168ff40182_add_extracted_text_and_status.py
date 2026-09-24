"""add extracted_text and status to resumes

Revision ID: ee168ff40182
Revises: bb0509b3a269
Create Date: 2026-08-03 09:50:00.000000+00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'ee168ff40182'
down_revision: Union[str, Sequence[str], None] = 'bb0509b3a269'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('resumes', sa.Column('extracted_text', sa.Text(), nullable=True))
    op.add_column('resumes', sa.Column('status', sa.String(length=50), nullable=False, server_default='uploaded'))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('resumes', 'status')
    op.drop_column('resumes', 'extracted_text')
