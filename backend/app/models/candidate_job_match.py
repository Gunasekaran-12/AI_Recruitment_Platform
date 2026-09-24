"""
Candidate Job Match Database Model

Represents candidate_job_matches table in MySQL storing calculated match scores,
skill overlaps, missing skills, and ranking metrics between Candidates and Jobs.
"""

from datetime import datetime
import uuid

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class CandidateJobMatch(Base):
    __tablename__ = "candidate_job_matches"

    __table_args__ = (
        UniqueConstraint("candidate_id", "job_id", name="uq_candidate_job_match"),
    )

    # Primary Key
    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
        index=True
    )

    # Foreign Keys
    candidate_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    job_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("jobs.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    resume_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("resumes.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )

    # Overall Match Score
    match_score: Mapped[float] = mapped_column(
        Float,
        default=0.0,
        nullable=False
    )

    # Breakdown Scores
    skill_score: Mapped[float] = mapped_column(
        Float,
        default=0.0,
        nullable=False
    )

    semantic_score: Mapped[float] = mapped_column(
        Float,
        default=0.0,
        nullable=False
    )

    experience_score: Mapped[float] = mapped_column(
        Float,
        default=0.0,
        nullable=False
    )

    matched_skills: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True
    )

    missing_skills: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True
    )

    experience_match: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False
    )

    # AI Recommendation
    recommendation: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True
    )

    # Recruiter Shortlist Flag
    is_shortlisted: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
        index=True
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

    job = relationship(
        "Job",
        foreign_keys=[job_id],
        lazy="selectin"
    )

    resume = relationship(
        "Resume",
        foreign_keys=[resume_id],
        lazy="selectin"
    )
