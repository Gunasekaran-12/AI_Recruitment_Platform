"""
Interview Pydantic Schemas
"""

from datetime import datetime
from enum import Enum
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field


# ==========================================================
# Enums
# ==========================================================

class InterviewType(str, Enum):
    ONLINE = "ONLINE"
    OFFLINE = "OFFLINE"
    PHONE = "PHONE"
    VIDEO = "VIDEO"
    AI = "AI"


class InterviewRound(str, Enum):
    HR = "HR"
    TECHNICAL = "TECHNICAL"
    MANAGER = "MANAGER"
    FINAL = "FINAL"


class InterviewStatus(str, Enum):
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


# ==========================================================
# Question & Answer Schemas
# ==========================================================

class InterviewQuestionSchema(BaseModel):
    id: UUID
    interview_id: UUID
    sequence_number: int
    question_text: str
    question_type: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class InterviewAnswerSchema(BaseModel):
    id: UUID
    interview_id: UUID
    question_id: UUID
    transcript: str
    duration: float
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class InterviewTranscriptItem(BaseModel):
    sequence_number: int
    question_id: UUID
    question_text: str
    question_type: str
    answer_text: str | None = None
    answer_duration: float | None = None
    created_at: datetime


class InterviewTranscriptResponse(BaseModel):
    interview_id: UUID
    candidate_id: UUID
    job_id: UUID
    total_questions: int
    items: list[InterviewTranscriptItem]


# ==========================================================
# Evaluation Schemas
# ==========================================================

class InterviewEvaluationResponse(BaseModel):
    id: UUID
    interview_id: UUID
    technical_score: int
    communication_score: int
    problem_solving_score: int
    relevance_score: int
    overall_score: int
    tone_sentiment_score: float | None = None
    highlights_json: dict | list | None = None
    decision_tree_json: dict | list | None = None
    fairness_audit_notes: str | None = None
    strengths: list[str] = []
    weaknesses: list[str] = []
    recommendation: str
    summary: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==========================================================
# Create
# ==========================================================

class InterviewCreate(BaseModel):
    application_id: str | None = None
    candidate_id: str
    recruiter_id: str | None = None
    company_id: str | None = None
    job_id: str

    interviewer_name: str | None = Field(default="AI Interviewer", max_length=100)
    interviewer_email: str | None = Field(default="interviewer@recruitai.com")

    interview_round: str = Field(default="TECHNICAL")
    interview_type: str = Field(default="VIDEO")

    scheduled_date: datetime
    start_time: datetime | None = None
    end_time: datetime | None = None

    meeting_link: str | None = None
    meeting_platform: str | None = None
    location: str | None = None
    allow_reassign: bool | None = Field(default=False, description="If true, updates existing active interview rather than skipping")


class BatchInterviewAssignRequest(BaseModel):
    candidate_ids: list[str] = Field(..., min_length=1, description="List of candidate IDs to assign")
    job_id: str = Field(..., description="Target Job ID")
    scheduled_date: datetime = Field(..., description="Interview date and time")
    interview_round: str = Field(default="TECHNICAL", description="Interview Round (TECHNICAL, BEHAVIORAL, etc.)")
    interview_type: str = Field(default="VIDEO", description="Format (VIDEO)")
    allow_reassign: bool = Field(default=False, description="Allow reassigning existing active interviews")


class BatchInterviewAssignResult(BaseModel):
    total_requested: int
    assigned_count: int
    reassigned_count: int
    skipped_count: int
    assigned_interviews: list[dict] = []
    message: str


class InterviewReassignRequest(BaseModel):
    scheduled_date: datetime
    interview_round: str | None = Field(default="TECHNICAL")
    interview_type: str | None = Field(default="VIDEO")
    interviewer_name: str | None = None
    notes: str | None = None


class InterviewInviteRequest(BaseModel):
    application_id: str | None = None
    candidate_id: str
    job_id: str
    scheduled_date: datetime
    interview_round: str = Field(default="TECHNICAL")
    interview_type: str = Field(default="VIDEO")
    timezone: str = Field(default="UTC", max_length=64)
    expires_in_hours: int = Field(default=72, ge=1, le=720)
    message: str | None = None


class InterviewInvitationResponseRequest(BaseModel):
    action: str = Field(..., description="'ACCEPT' or 'DECLINE'")
    preferred_date: datetime | None = None
    notes: str | None = None


class InterviewCancelRequest(BaseModel):
    reason: str | None = None


class InterviewDecisionRequest(BaseModel):
    decision: str = Field(..., description="RECOMMEND_NEXT_ROUND, NEEDS_REVIEW, NOT_RECOMMENDED, HIRED, REJECTED")
    notes: str | None = None




# ==========================================================
# Update
# ==========================================================

class InterviewUpdate(BaseModel):
    interviewer_name: str | None = None
    interviewer_email: EmailStr | None = None

    interview_round: InterviewRound | None = None
    interview_type: InterviewType | None = None

    scheduled_date: datetime | None = None
    start_time: datetime | None = None
    end_time: datetime | None = None

    meeting_link: str | None = None
    meeting_platform: str | None = None
    location: str | None = None

    interview_status: InterviewStatus | None = None


# ==========================================================
# Feedback
# ==========================================================

class InterviewFeedback(BaseModel):
    technical_score: int | None = Field(default=None, ge=0, le=100)
    communication_score: int | None = Field(default=None, ge=0, le=100)
    problem_solving_score: int | None = Field(default=None, ge=0, le=100)

    interviewer_feedback: str | None = None
    recruiter_notes: str | None = None
    recommendation: str | None = None


# ==========================================================
# Response
# ==========================================================

class InterviewResponse(BaseModel):
    id: UUID | str

    application_id: UUID | str | None = None
    candidate_id: UUID | str
    recruiter_id: UUID | str
    company_id: UUID | str | None = None
    job_id: UUID | str

    interviewer_name: str | None = None
    interviewer_email: str | None = None

    interview_round: str
    interview_type: str
    interview_status: str

    invited_at: datetime | None = None
    responded_at: datetime | None = None
    expires_at: datetime | None = None
    timezone: str | None = "UTC"
    screen_share_required: bool | None = False
    candidate_notes: str | None = None

    started_at: datetime | None = None
    completed_at: datetime | None = None
    duration: int | None = None
    current_question: int | None = None
    total_questions: int | None = None

    scheduled_date: datetime
    start_time: datetime | None = None
    end_time: datetime | None = None

    meeting_link: str | None = None
    meeting_platform: str | None = None
    location: str | None = None

    technical_score: int | None = None
    communication_score: int | None = None
    problem_solving_score: int | None = None
    overall_score: int | None = None
    integrity_score: float | None = 100.0

    interviewer_feedback: str | None = None
    recruiter_notes: str | None = None
    recommendation: str | None = None

    created_at: datetime
    updated_at: datetime

    evaluation: InterviewEvaluationResponse | None = None

    model_config = ConfigDict(from_attributes=True)


# ==========================================================
# Pagination
# ==========================================================

class PaginatedInterviewResponse(BaseModel):
    total: int
    page: int
    size: int
    items: list[InterviewResponse]


# ==========================================================
# Interview Event Schemas (Proctoring)
# ==========================================================

class InterviewEventCreate(BaseModel):
    event_type: str = Field(..., max_length=100, description="Type of proctoring event: FACE_NOT_DETECTED, MULTIPLE_FACES_DETECTED, etc.")
    severity: str = Field(default="low", max_length=20, description="Severity: low, medium, high")
    confidence_score: float | None = Field(default=None, ge=0.0, le=1.0, description="Signal confidence score between 0 and 1")
    duration: float | None = Field(default=None, description="Duration of the event in seconds")
    description: str | None = Field(default=None, description="Freeform description")
    event_metadata: dict | None = Field(default=None, description="Additional structured metadata")
    metadata: dict | None = Field(default=None, description="Legacy alias for event_metadata")
    occurred_at: datetime | None = Field(default=None, description="Client-side UTC timestamp when event occurred")


class InterviewEventAppealRequest(BaseModel):
    explanation: str = Field(..., min_length=3, max_length=2000)


class InterviewEventReviewRequest(BaseModel):
    processing_status: str = Field(..., description="DISMISSED, CONFIRMED, APPEAL_ACCEPTED, APPEAL_REJECTED")
    review_notes: str | None = None


class InterviewEventResponse(BaseModel):
    id: UUID | str
    interview_id: UUID | str
    candidate_id: UUID | str | None = None
    event_type: str
    severity: str
    confidence_score: float | None = None
    processing_status: str = "RECORDED"
    duration: float | None = None
    description: str | None = None
    event_metadata: dict | None = None
    candidate_explanation: str | None = None
    reviewed_by: UUID | str | None = None
    review_notes: str | None = None
    occurred_at: datetime | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)