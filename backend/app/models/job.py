"""
Job Database Model

Represents jobs table in MySQL with soft-delete capabilities and relationships to Company and User (Recruiter).
"""

from datetime import datetime
import uuid

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class Job(Base):
    __tablename__ = "jobs"

    __table_args__ = (
        Index("ix_jobs_status_deleted_created", "status", "deleted_at", "created_at"),
    )

    # Primary Key
    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
        index=True
    )

    # Foreign Keys
    company_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("companies.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    recruiter_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    # Core Attributes
    title: Mapped[str] = mapped_column(
        String(255),
        index=True,
        nullable=False
    )

    description: Mapped[str] = mapped_column(
        Text,
        nullable=False
    )

    requirements: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )

    responsibilities: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )

    skills: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True
    )

    employment_type: Mapped[str] = mapped_column(
        String(50),
        index=True,
        nullable=False,
        default="full_time"
    )

    experience_level: Mapped[str] = mapped_column(
        String(50),
        index=True,
        nullable=False,
        default="mid"
    )

    salary_min: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True
    )

    salary_max: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True
    )

    currency: Mapped[str] = mapped_column(
        String(10),
        default="USD",
        nullable=False
    )

    location: Mapped[str] = mapped_column(
        String(255),
        index=True,
        nullable=False
    )

    work_mode: Mapped[str] = mapped_column(
        String(50),
        index=True,
        default="on_site",
        nullable=False
    )

    openings: Mapped[int] = mapped_column(
        Integer,
        default=1,
        nullable=False
    )

    application_deadline: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default="draft",
        index=True,
        nullable=False
    )

    is_featured: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        index=True,
        nullable=False
    )

    views_count: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False
    )

    applications_count: Mapped[int] = mapped_column(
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

    # Soft delete tracking
    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
        index=True
    )

    # Relationships
    company = relationship(
        "Company",
        backref="jobs",
        lazy="selectin"
    )

    recruiter = relationship(
        "User",
        foreign_keys=[recruiter_id],
        backref="posted_jobs",
        lazy="selectin"
    )

    interviews = relationship(
    "Interview",
    back_populates="job",
    cascade="all, delete-orphan",
)
