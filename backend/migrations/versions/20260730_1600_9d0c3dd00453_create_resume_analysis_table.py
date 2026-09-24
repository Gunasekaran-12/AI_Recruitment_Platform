"""create resume analyses table

Revision ID: 9d0c3dd00453
Revises: 8c9b2cc00342
Create Date: 2026-07-30 16:00:00.000000+00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '9d0c3dd00453'
down_revision: Union[str, Sequence[str], None] = '8c9b2cc00342'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table('resume_analyses',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('resume_id', sa.String(length=36), nullable=False),
        sa.Column('extracted_skills', sa.JSON(), nullable=True),
        sa.Column('extracted_education', sa.JSON(), nullable=True),
        sa.Column('extracted_experience', sa.JSON(), nullable=True),
        sa.Column('extracted_projects', sa.JSON(), nullable=True),
        sa.Column('extracted_certifications', sa.JSON(), nullable=True),
        sa.Column('extracted_languages', sa.JSON(), nullable=True),
        sa.Column('total_experience', sa.Float(), nullable=False, server_default='0.0'),
        sa.Column('ats_score', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('match_score', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('ai_summary', sa.Text(), nullable=True),
        sa.Column('ai_feedback', sa.JSON(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=False),
        sa.Column('updated_at', sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(['resume_id'], ['resumes.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('resume_id')
    )
    op.create_index(op.f('ix_resume_analyses_id'), 'resume_analyses', ['id'], unique=False)
    op.create_index(op.f('ix_resume_analyses_resume_id'), 'resume_analyses', ['resume_id'], unique=True)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f('ix_resume_analyses_resume_id'), table_name='resume_analyses')
    op.drop_index(op.f('ix_resume_analyses_id'), table_name='resume_analyses')
    op.drop_table('resume_analyses')
