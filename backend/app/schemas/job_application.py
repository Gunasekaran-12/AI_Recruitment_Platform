"""
Job Application Pydantic Schemas

Validates request payloads and formats response structures for Job Application management.
"""

from datetime import datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.job import JobResponse
from app.schemas.user import UserResponse
from app.schemas.resume import ResumeResponse


class ApplicationStatus(str, Enum):
    APPLIED = "APPLIED"
    REVIEWING = "REVIEWING"
    SHORTLISTED = "SHORTLISTED"
    INVITED = "INVITED"
    INTERVIEW_SCHEDULED = "INTERVIEW_SCHEDULED"
    INTERVIEWED = "INTERVIEWED"
    OFFERED = "OFFERED"
    HIRED = "HIRED"
    REJECTED = "REJECTED"
    WITHDRAWN = "WITHDRAWN"


class JobApplicationCreate(BaseModel):
    """
    Schema for applying to a Job position.
    """
    job_id: str = Field(..., description="Target Job UUID")
    resume_id: str | None = Field(default=None, description="Attached Resume UUID")
    cover_letter: str | None = Field(default=None, description="Optional cover letter text")


class JobApplicationUpdate(BaseModel):
    """
    Schema for updating job application notes, assessment, and status by recruiters.
    """
    status: ApplicationStatus | None = Field(default=None, description="Application status")
    interview_date: datetime | None = Field(default=None, description="Scheduled interview timestamp")
    interview_notes: str | None = Field(default=None, description="Notes from the interview")
    recruiter_notes: str | None = Field(default=None, description="Internal recruiter evaluation notes")
    rating: int | None = Field(default=None, ge=1, le=5, description="Recruiter score/rating (1 to 5 stars)")
    rejection_reason: str | None = Field(default=None, description="Reason for rejection if applicable")


class JobApplicationStatusUpdate(BaseModel):
    """
    Schema for updating only application status and high-level recruiter feedback.
    """
    status: ApplicationStatus = Field(..., description="Target application status")
    recruiter_notes: str | None = Field(default=None, description="Optional recruiter notes")
    rejection_reason: str | None = Field(default=None, description="Reason if status is REJECTED")


class JobApplicationResponse(BaseModel):
    """
    Serialized Job Application output response.
    """
    id: str
    job_id: str
    candidate_id: str
    recruiter_id: str | None = None
    resume_id: str | None = None
    cover_letter: str | None = None
    status: str
    applied_at: datetime
    reviewed_at: datetime | None = None
    interview_date: datetime | None = None
    interview_notes: str | None = None
    recruiter_notes: str | None = None
    rating: int | None = None
    rejection_reason: str | None = None
    created_at: datetime
    updated_at: datetime
    job: JobResponse | None = None
    candidate: UserResponse | None = None
    resume: ResumeResponse | None = None

    model_config = ConfigDict(from_attributes=True)


class PaginatedJobApplicationResponse(BaseModel):
    """
    Paginated result wrapper for Job Applications.
    """
    items: list[JobApplicationResponse]
    total: int
    page: int
    size: int
    pages: int
