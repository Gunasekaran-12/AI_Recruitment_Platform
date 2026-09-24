"""
Candidate Profile Database Model

Represents candidate_profiles table in MySQL storing candidate preferences,
availability status, professional headline, and profile completeness metrics.
"""

from datetime import datetime
import uuid

from sqlalchemy import (
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class CandidateProfile(Base):
    __tablename__ = "candidate_profiles"

    # Primary Key
    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
        index=True
    )

    # One-to-One with User (Candidate)
    candidate_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True
    )

    # Professional Details
    headline: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True
    )

    bio: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )

    # Preferences (JSON arrays)
    preferred_roles: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True
    )

    preferred_locations: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True
    )

    preferred_work_mode: Mapped[str | None] = mapped_column(
        String(50),
        nullable=True
    )

    preferred_salary_min: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True
    )

    preferred_salary_max: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True
    )

    preferred_currency: Mapped[str] = mapped_column(
        String(10),
        default="USD",
        nullable=False
    )

    # Experience & Availability
    total_experience_years: Mapped[float] = mapped_column(
        Float,
        default=0.0,
        nullable=False
    )

    availability_status: Mapped[str] = mapped_column(
        String(20),
        default="available",
        nullable=False,
        index=True
    )

    # Profile Quality
    profile_completeness: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False
    )

    # Time tracking
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False
    )

    # Relationships
    candidate = relationship(
        "User",
        foreign_keys=[candidate_id],
        lazy="selectin"
    )
