"""add next gen interview tables and columns

Revision ID: c34d5ef67890
Revises: b23c4de56789
Create Date: 2026-09-15 00:00:00.000000+00:00
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = 'c34d5ef67890'
down_revision: Union[str, Sequence[str], None] = 'b23c4de56789'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()

    # 1. Create interview_plans table if not present
    if 'interview_plans' not in tables:
        op.create_table(
            'interview_plans',
            sa.Column('id', sa.String(length=36), nullable=False),
            sa.Column('interview_id', sa.String(length=36), nullable=False),
            sa.Column('question_count', sa.Integer(), nullable=False, server_default='6'),
            sa.Column('target_duration_minutes', sa.Integer(), nullable=False, server_default='30'),
            sa.Column('difficulty_progression', sa.String(length=50), nullable=False, server_default='ADAPTIVE'),
            sa.Column('topic_allocation', sa.JSON(), nullable=True),
            sa.Column('plan_json', sa.JSON(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(['interview_id'], ['interviews.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id')
        )
        op.create_index(op.f('ix_interview_plans_id'), 'interview_plans', ['id'], unique=False)
        op.create_index(op.f('ix_interview_plans_interview_id'), 'interview_plans', ['interview_id'], unique=True)

    # 2. Add columns to interviews table
    int_cols = [c['name'] for c in inspector.get_columns('interviews')]
    if 'is_practice' not in int_cols:
        op.add_column('interviews', sa.Column('is_practice', sa.Boolean(), nullable=False, server_default=sa.text('false')))
    if 'is_text_only' not in int_cols:
        op.add_column('interviews', sa.Column('is_text_only', sa.Boolean(), nullable=False, server_default=sa.text('false')))
    if 'language' not in int_cols:
        op.add_column('interviews', sa.Column('language', sa.String(length=10), nullable=False, server_default='en'))
    if 'integrity_score' not in int_cols:
        op.add_column('interviews', sa.Column('integrity_score', sa.Float(), nullable=False, server_default='100.0'))

    # 3. Add columns to interview_events table
    evt_cols = [c['name'] for c in inspector.get_columns('interview_events')]
    if 'previous_hash' not in evt_cols:
        op.add_column('interview_events', sa.Column('previous_hash', sa.String(length=64), nullable=True))
    if 'event_hash' not in evt_cols:
        op.add_column('interview_events', sa.Column('event_hash', sa.String(length=64), nullable=True))
    if 'integrity_signal' not in evt_cols:
        op.add_column('interview_events', sa.Column('integrity_signal', sa.String(length=20), nullable=False, server_default='NORMAL'))

    # 4. Add columns to interview_evaluations table
    eval_cols = [c['name'] for c in inspector.get_columns('interview_evaluations')]
    if 'tone_sentiment_score' not in eval_cols:
        op.add_column('interview_evaluations', sa.Column('tone_sentiment_score', sa.Float(), nullable=True))
    if 'confidence_tone_score' not in eval_cols:
        op.add_column('interview_evaluations', sa.Column('confidence_tone_score', sa.Float(), nullable=True))
    if 'hesitation_score' not in eval_cols:
        op.add_column('interview_evaluations', sa.Column('hesitation_score', sa.Float(), nullable=True))
    if 'highlights_json' not in eval_cols:
        op.add_column('interview_evaluations', sa.Column('highlights_json', sa.JSON(), nullable=True))
    if 'decision_tree_json' not in eval_cols:
        op.add_column('interview_evaluations', sa.Column('decision_tree_json', sa.JSON(), nullable=True))
    if 'fairness_audit_notes' not in eval_cols:
        op.add_column('interview_evaluations', sa.Column('fairness_audit_notes', sa.Text(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()

    if 'interview_plans' in tables:
        op.drop_index(op.f('ix_interview_plans_interview_id'), table_name='interview_plans')
        op.drop_index(op.f('ix_interview_plans_id'), table_name='interview_plans')
        op.drop_table('interview_plans')
