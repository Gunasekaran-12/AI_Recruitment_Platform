"""
Interview Database Model

Represents interview scheduling, evaluation, and feedback.
"""

from datetime import datetime
import enum
import uuid

from sqlalchemy import (
    Boolean,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


# ==========================
# Enums
# ==========================

class InterviewType(str, enum.Enum):
    ONLINE = "ONLINE"
    OFFLINE = "OFFLINE"
    PHONE = "PHONE"
    VIDEO = "VIDEO"
    AI = "AI"


class InterviewRound(str, enum.Enum):
    HR = "HR"
    TECHNICAL = "TECHNICAL"
    MANAGER = "MANAGER"
    FINAL = "FINAL"


class InterviewStatus(str, enum.Enum):
    INVITED = "INVITED"
    ACCEPTED = "ACCEPTED"
    DECLINED = "DECLINED"
    SCHEDULED = "SCHEDULED"
    WAITING = "WAITING"
    IN_PROGRESS = "IN_PROGRESS"
    RESCHEDULED = "RESCHEDULED"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"
    NO_SHOW = "NO_SHOW"
    PASSED = "PASSED"
    FAILED = "FAILED"


# ==========================
# Interview Model
# ==========================

class Interview(Base):
    __tablename__ = "interviews"

    # Primary Key
    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
        index=True,
    )

    # Relationships (Foreign Keys)
    application_id: Mapped[str | None] = mapped_column(
        ForeignKey("job_applications.id", ondelete="CASCADE"),
        nullable=True,
    )

    candidate_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    recruiter_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    company_id: Mapped[str | None] = mapped_column(
        ForeignKey("companies.id", ondelete="CASCADE"),
        nullable=True,
    )

    job_id: Mapped[str] = mapped_column(
        ForeignKey("jobs.id", ondelete="CASCADE"),
        nullable=False,
    )

    # Interview Details
    interviewer_name: Mapped[str] = mapped_column(String(100))
    interviewer_email: Mapped[str] = mapped_column(String(255))

    interview_round: Mapped[str] = mapped_column(
        String(50),
        default="TECHNICAL",
        nullable=False,
    )

    interview_type: Mapped[str] = mapped_column(
        String(50),
        default="VIDEO",
        nullable=False,
    )

    interview_status: Mapped[str] = mapped_column(
        String(50),
        default="SCHEDULED",
        nullable=False,
    )

    # Real-Time Voice Session Metadata
    started_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    duration: Mapped[int | None] = mapped_column(Integer, default=0, nullable=True) # duration in seconds
    current_question: Mapped[int | None] = mapped_column(Integer, default=0, nullable=True)
    total_questions: Mapped[int | None] = mapped_column(Integer, default=6, nullable=True)

    # Invitation & Candidate Response Lifecycle
    invited_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    timezone: Mapped[str] = mapped_column(String(64), default="UTC", nullable=False)
    screen_share_required: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    candidate_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Next-Gen System Features
    is_practice: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_text_only: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    language: Mapped[str] = mapped_column(String(10), default="en", nullable=False)
    integrity_score: Mapped[float] = mapped_column(Float, default=100.0, nullable=False)

    # Schedule
    scheduled_date: Mapped[datetime] = mapped_column(DateTime)
    start_time: Mapped[datetime] = mapped_column(DateTime)
    end_time: Mapped[datetime] = mapped_column(DateTime)

    meeting_link: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True,
    )

    meeting_platform: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    location: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )

    # Evaluation
    technical_score: Mapped[int | None] = mapped_column(Integer)
    communication_score: Mapped[int | None] = mapped_column(Integer)
    problem_solving_score: Mapped[int | None] = mapped_column(Integer)
    overall_score: Mapped[int | None] = mapped_column(Integer)

    interviewer_feedback: Mapped[str | None] = mapped_column(Text)
    recruiter_notes: Mapped[str | None] = mapped_column(Text)

    recommendation: Mapped[str | None] = mapped_column(
        String(50),
    )

    # Audit
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    cancelled_at: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
    )

    # Relationships
    application = relationship("JobApplication", back_populates="interviews")

    candidate = relationship(
        "User",
        foreign_keys=[candidate_id],
        lazy="selectin",
    )

    recruiter = relationship(
        "User",
        foreign_keys=[recruiter_id],
        lazy="selectin",
    )

    company = relationship(
        "Company",
        back_populates="interviews",
        lazy="selectin",
    )

    job = relationship(
        "Job",
        back_populates="interviews",
        lazy="selectin",
    )

    questions = relationship(
        "InterviewQuestion",
        back_populates="interview",
        cascade="all, delete-orphan",
        order_by="InterviewQuestion.sequence_number",
        lazy="selectin",
    )

    answers = relationship(
        "InterviewAnswer",
        back_populates="interview",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    evaluation = relationship(
        "InterviewEvaluation",
        back_populates="interview",
        uselist=False,
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    events = relationship(
        "InterviewEvent",
        back_populates="interview",
        cascade="all, delete-orphan",
        order_by="InterviewEvent.created_at",
        lazy="selectin",
    )