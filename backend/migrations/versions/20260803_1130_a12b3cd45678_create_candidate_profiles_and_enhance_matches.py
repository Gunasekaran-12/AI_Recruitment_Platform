"""create candidate profiles table and enhance matches

Revision ID: a12b3cd45678
Revises: f78e9aa00193
Create Date: 2026-08-03 11:30:00.000000+00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a12b3cd45678'
down_revision: Union[str, Sequence[str], None] = 'f78e9aa00193'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()

    # 1. Create candidate_profiles table if not present
    if 'candidate_profiles' not in tables:
        op.create_table(
            'candidate_profiles',
            sa.Column('id', sa.String(length=36), nullable=False),
            sa.Column('candidate_id', sa.String(length=36), nullable=False),
            sa.Column('headline', sa.String(length=255), nullable=True),
            sa.Column('bio', sa.Text(), nullable=True),
            sa.Column('preferred_roles', sa.JSON(), nullable=True),
            sa.Column('preferred_locations', sa.JSON(), nullable=True),
            sa.Column('preferred_work_mode', sa.String(length=50), nullable=True),
            sa.Column('preferred_salary_min', sa.Integer(), nullable=True),
            sa.Column('preferred_salary_max', sa.Integer(), nullable=True),
            sa.Column('preferred_currency', sa.String(length=10), nullable=False, server_default='USD'),
            sa.Column('total_experience_years', sa.Float(), nullable=False, server_default='0.0'),
            sa.Column('availability_status', sa.String(length=20), nullable=False, server_default='available'),
            sa.Column('profile_completeness', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(['candidate_id'], ['users.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('candidate_id', name='uq_candidate_profile_candidate_id')
        )
        op.create_index(op.f('ix_candidate_profiles_id'), 'candidate_profiles', ['id'], unique=False)
        op.create_index(op.f('ix_candidate_profiles_candidate_id'), 'candidate_profiles', ['candidate_id'], unique=True)
        op.create_index(op.f('ix_candidate_profiles_availability_status'), 'candidate_profiles', ['availability_status'], unique=False)

    # 2. Add new columns to candidate_job_matches table if not present
    match_cols = [c['name'] for c in inspector.get_columns('candidate_job_matches')]
    if 'skill_score' not in match_cols:
        op.add_column('candidate_job_matches', sa.Column('skill_score', sa.Float(), nullable=False, server_default='0.0'))
    if 'semantic_score' not in match_cols:
        op.add_column('candidate_job_matches', sa.Column('semantic_score', sa.Float(), nullable=False, server_default='0.0'))
    if 'experience_score' not in match_cols:
        op.add_column('candidate_job_matches', sa.Column('experience_score', sa.Float(), nullable=False, server_default='0.0'))
    if 'recommendation' not in match_cols:
        op.add_column('candidate_job_matches', sa.Column('recommendation', sa.String(length=500), nullable=True))
    if 'is_shortlisted' not in match_cols:
        op.add_column('candidate_job_matches', sa.Column('is_shortlisted', sa.Boolean(), nullable=False, server_default=sa.text('false')))
        op.create_index(op.f('ix_candidate_job_matches_is_shortlisted'), 'candidate_job_matches', ['is_shortlisted'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    match_cols = [c['name'] for c in inspector.get_columns('candidate_job_matches')]
    tables = inspector.get_table_names()

    if 'is_shortlisted' in match_cols:
        op.drop_index(op.f('ix_candidate_job_matches_is_shortlisted'), table_name='candidate_job_matches')
        op.drop_column('candidate_job_matches', 'is_shortlisted')
    if 'recommendation' in match_cols:
        op.drop_column('candidate_job_matches', 'recommendation')
    if 'experience_score' in match_cols:
        op.drop_column('candidate_job_matches', 'experience_score')
    if 'semantic_score' in match_cols:
        op.drop_column('candidate_job_matches', 'semantic_score')
    if 'skill_score' in match_cols:
        op.drop_column('candidate_job_matches', 'skill_score')

    if 'candidate_profiles' in tables:
        op.drop_index(op.f('ix_candidate_profiles_availability_status'), table_name='candidate_profiles')
        op.drop_index(op.f('ix_candidate_profiles_candidate_id'), table_name='candidate_profiles')
        op.drop_index(op.f('ix_candidate_profiles_id'), table_name='candidate_profiles')
        op.drop_table('candidate_profiles')

