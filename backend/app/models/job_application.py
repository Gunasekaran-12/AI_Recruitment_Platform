"""
Job Application Database Model

Represents job_applications table in MySQL with status tracking, interview details,
and relationships to Job, User (Candidate/Recruiter).
"""

from datetime import datetime
import uuid

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base



class JobApplication(Base):
    __tablename__ = "job_applications"

    __table_args__ = (
        UniqueConstraint(
            "job_id", "candidate_id", "deleted_at",
            name="uq_job_candidate_application"
        ),
    )

    # Primary Key
    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
        index=True
    )

    # Foreign Keys
    job_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("jobs.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    candidate_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    recruiter_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )

    resume_id: Mapped[str | None] = mapped_column(
    String(36),
    ForeignKey(
        "resumes.id",
        ondelete="SET NULL"
    ),
    nullable=True,
    index=True
)

    # Content & Notes
    cover_letter: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )

    # Status Tracking
    status: Mapped[str] = mapped_column(
        String(50),
        default="APPLIED",
        index=True,
        nullable=False
    )

    applied_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False
    )

    reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True
    )

    # Interview & Recruiter Assessment
    interview_date: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True
    )

    interview_notes: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )

    recruiter_notes: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )

    rating: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True
    )

    rejection_reason: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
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

    # Soft delete tracking
    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
        index=True
    )

    # Relationships
    job = relationship(
        "Job",
        backref="applications",
        lazy="selectin"
    )

    candidate = relationship(
        "User",
        foreign_keys=[candidate_id],
        backref="job_applications",
        lazy="selectin"
    )

    recruiter = relationship(
        "User",
        foreign_keys=[recruiter_id],
        lazy="selectin"
    )

    resume = relationship(
        "Resume",
        foreign_keys=[resume_id],
        lazy="selectin"
    )

    interviews = relationship(
    "Interview",
    back_populates="application",
    cascade="all, delete-orphan",
)
