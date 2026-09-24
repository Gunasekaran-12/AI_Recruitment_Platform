from app.schemas.auth import (
    LoginRequest,
    RefreshTokenRequest,
    TokenPayload,
    TokenResponse,
)
from app.schemas.company import (
    CompanyCreate,
    CompanyResponse,
    CompanyUpdate,
    PaginatedCompanyResponse,
)
from app.schemas.job import (
    EmploymentType,
    ExperienceLevel,
    JobCreate,
    JobResponse,
    JobStatus,
    JobStatusUpdate,
    JobUpdate,
    PaginatedJobResponse,
    WorkMode,
)
from app.schemas.job_application import (
    ApplicationStatus,
    JobApplicationCreate,
    JobApplicationResponse,
    JobApplicationStatusUpdate,
    JobApplicationUpdate,
    PaginatedJobApplicationResponse,
)
from app.schemas.resume import (
    PaginatedResumeResponse,
    ResumeResponse,
    ResumeUpdate,
)
from app.schemas.resume_analysis import (
    ATSScoreRequest,
    JobMatchRequest,
    JobMatchResponse,
    ResumeAnalysisResponse,
    ResumeFeedbackRequest,
    ResumeParseRequest,
)
from app.schemas.user import (
    UserCreate,
    UserResponse,
    UserUpdate,
)
from app.schemas.candidate_profile import (
    CandidateProfileCreate,
    CandidateProfileUpdate,
    CandidateProfileResponse,
    CandidateMatchResponse,
    CandidateRankingResponse,
    RecommendationResponse,
    BatchMatchRequest,
)

__all__ = [
    "UserCreate",
    "UserUpdate",
    "UserResponse",
    "LoginRequest",
    "TokenResponse",
    "RefreshTokenRequest",
    "TokenPayload",

    "CompanyCreate",
    "CompanyUpdate",
    "CompanyResponse",
    "PaginatedCompanyResponse",

    "JobCreate",
    "JobUpdate",
    "JobStatusUpdate",
    "JobResponse",
    "PaginatedJobResponse",
    "EmploymentType",
    "ExperienceLevel",
    "WorkMode",
    "JobStatus",

    "ApplicationStatus",
    "JobApplicationCreate",
    "JobApplicationUpdate",
    "JobApplicationStatusUpdate",
    "JobApplicationResponse",
    "PaginatedJobApplicationResponse",

    "ResumeResponse",
    "ResumeUpdate",
    "PaginatedResumeResponse",

    "ResumeParseRequest",
    "JobMatchRequest",
    "ATSScoreRequest",
    "ResumeFeedbackRequest",
    "ResumeAnalysisResponse",
    "JobMatchResponse",

    # Phase 11 Candidate Matching
    "CandidateProfileCreate",
    "CandidateProfileUpdate",
    "CandidateProfileResponse",
    "CandidateMatchResponse",
    "CandidateRankingResponse",
    "RecommendationResponse",
    "BatchMatchRequest",
]