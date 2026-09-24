"""
Interview Evaluation Model

Represents detailed multi-metric AI evaluation generated upon interview completion.
"""

from datetime import datetime
import uuid

from sqlalchemy import DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class InterviewEvaluation(Base):
    __tablename__ = "interview_evaluations"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
        index=True,
    )

    interview_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("interviews.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )

    technical_score: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )

    communication_score: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )

    problem_solving_score: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )

    relevance_score: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )

    overall_score: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )

    # Vocal Tone & Sentiment Signal (5th Axis)
    tone_sentiment_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    confidence_tone_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    hesitation_score: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Highlights & Decision Tree JSON
    highlights_json: Mapped[dict | list | None] = mapped_column(JSON, nullable=True)
    decision_tree_json: Mapped[dict | list | None] = mapped_column(JSON, nullable=True)

    # Bias Mitigation Audit Notes
    fairness_audit_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    strengths: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True,
    )

    weaknesses: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True,
    )

    recommendation: Mapped[str] = mapped_column(
        String(50),
        default="CONSIDER",
        nullable=False,
    )

    summary: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
    )

    # Relationships
    interview = relationship("Interview", back_populates="evaluation")
