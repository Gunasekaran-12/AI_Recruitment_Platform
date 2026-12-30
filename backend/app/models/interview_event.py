"""
Interview Event Model

Represents proctoring and monitoring events logged during an AI voice interview session.
Events include: tab_switch, focus_lost, focus_gained, multiple_faces, face_not_detected, etc.
"""

from datetime import datetime
import uuid

from sqlalchemy import DateTime, Float, ForeignKey, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class InterviewEvent(Base):
    __tablename__ = "interview_events"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
        index=True,
    )

    interview_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("interviews.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    candidate_id: Mapped[str | None] = mapped_column(
        String(36),
        nullable=True,
        index=True,
    )

    # Event type: tab_switch, focus_lost, focus_gained, multiple_faces, face_not_detected,
    #             audio_noise, connection_interrupted, reconnected, screen_share_detected, etc.
    event_type: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    # Severity: low, medium, high
    severity: Mapped[str] = mapped_column(
        String(20),
        default="low",
        nullable=False,
    )

    confidence_score: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    processing_status: Mapped[str] = mapped_column(
        String(30),
        default="RECORDED",
        nullable=False,
    )

    # Optional duration of the event in seconds (for focus_lost, etc.)
    duration: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    # Optional freeform description
    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    # Candidate appeal & human review
    candidate_explanation: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    review_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Additional structured event metadata (JSON)
    event_metadata: Mapped[dict | None] = mapped_column(
        JSON,
        nullable=True,
    )

    # Immutable Hash Chaining for Proctoring Integrity
    previous_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    event_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    integrity_signal: Mapped[str] = mapped_column(String(20), default="NORMAL", nullable=False)

    # Timestamp when the event occurred (client-side UTC)
    occurred_at: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
    )

    # Relationships
    interview = relationship("Interview", back_populates="events")
