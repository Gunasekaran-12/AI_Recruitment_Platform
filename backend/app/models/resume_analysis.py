"""
Resume Analysis Database Model

Represents resume_analyses table in MySQL storing extracted AI parsing metrics,
skills, education, experience, ATS score, match score, and feedback.
"""

from datetime import datetime
import uuid

from sqlalchemy import (
    JSON,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class ResumeAnalysis(Base):
    __tablename__ = "resume_analyses"

    # Primary Key
    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
        index=True
    )

    # Resume Reference (One-to-One relationship)
    resume_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("resumes.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True
    )

    # Extracted Structured Data (JSON arrays & dicts)
    extracted_skills: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True
    )

    extracted_education: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True
    )

    extracted_experience: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True
    )

    extracted_projects: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True
    )

    extracted_certifications: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True
    )

    extracted_languages: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True
    )

    # Calculated Metrics
    total_experience: Mapped[float] = mapped_column(
        Float,
        default=0.0,
        nullable=False
    )

    ats_score: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False
    )

    match_score: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False
    )

    # AI Text Summaries & Feedback
    ai_summary: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )

    ai_feedback: Mapped[dict | None] = mapped_column(
        JSON,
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

    # Relationships
    resume = relationship(
        "Resume",
        backref="analysis",
        lazy="selectin"
    )
