"""add onboarding, proctoring appeals, and interview lifecycle columns

Revision ID: d45e6fa78901
Revises: c34d5ef67890
Create Date: 2026-12-17 00:00:00.000000+00:00
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "d45e6fa78901"
down_revision: Union[str, Sequence[str], None] = "c34d5ef67890"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    int_cols = [c["name"] for c in inspector.get_columns("interviews")]
    if "invited_at" not in int_cols:
        op.add_column("interviews", sa.Column("invited_at", sa.DateTime(), nullable=True))
    if "responded_at" not in int_cols:
        op.add_column("interviews", sa.Column("responded_at", sa.DateTime(), nullable=True))
    if "expires_at" not in int_cols:
        op.add_column("interviews", sa.Column("expires_at", sa.DateTime(), nullable=True))
    if "timezone" not in int_cols:
        op.add_column("interviews", sa.Column("timezone", sa.String(length=64), nullable=False, server_default="UTC"))
    if "screen_share_required" not in int_cols:
        op.add_column("interviews", sa.Column("screen_share_required", sa.Boolean(), nullable=False, server_default=sa.text("false")))
    if "candidate_notes" not in int_cols:
        op.add_column("interviews", sa.Column("candidate_notes", sa.Text(), nullable=True))

    evt_cols = [c["name"] for c in inspector.get_columns("interview_events")]
    if "candidate_id" not in evt_cols:
        op.add_column("interview_events", sa.Column("candidate_id", sa.String(length=36), nullable=True))
    if "confidence_score" not in evt_cols:
        op.add_column("interview_events", sa.Column("confidence_score", sa.Float(), nullable=True))
    if "processing_status" not in evt_cols:
        op.add_column("interview_events", sa.Column("processing_status", sa.String(length=30), nullable=False, server_default="RECORDED"))
    if "candidate_explanation" not in evt_cols:
        op.add_column("interview_events", sa.Column("candidate_explanation", sa.Text(), nullable=True))
    if "reviewed_by" not in evt_cols:
        op.add_column("interview_events", sa.Column("reviewed_by", sa.String(length=36), nullable=True))
    if "review_notes" not in evt_cols:
        op.add_column("interview_events", sa.Column("review_notes", sa.Text(), nullable=True))

    settings_cols = [c["name"] for c in inspector.get_columns("user_settings")]
    if "onboarding_state" not in settings_cols:
        op.add_column("user_settings", sa.Column("onboarding_state", sa.JSON(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    settings_cols = [c["name"] for c in inspector.get_columns("user_settings")]
    if "onboarding_state" in settings_cols:
        op.drop_column("user_settings", "onboarding_state")

    evt_cols = [c["name"] for c in inspector.get_columns("interview_events")]
    for col in ["review_notes", "reviewed_by", "candidate_explanation", "processing_status", "confidence_score", "candidate_id"]:
        if col in evt_cols:
            op.drop_column("interview_events", col)

    int_cols = [c["name"] for c in inspector.get_columns("interviews")]
    for col in ["screen_share_required", "timezone", "expires_at"]:
        if col in int_cols:
            op.drop_column("interviews", col)
