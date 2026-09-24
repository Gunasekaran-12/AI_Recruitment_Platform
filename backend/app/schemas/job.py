"""
Job Pydantic Schemas

Validates request payloads and formats response structures for Job management endpoints.
"""

from datetime import datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.company import CompanyResponse
from app.schemas.user import UserResponse


class EmploymentType(str, Enum):
    FULL_TIME = "full_time"
    PART_TIME = "part_time"
    CONTRACT = "contract"
    INTERNSHIP = "internship"
    FREELANCE = "freelance"


class ExperienceLevel(str, Enum):
    ENTRY = "entry"
    MID = "mid"
    SENIOR = "senior"
    LEAD = "lead"
    EXECUTIVE = "executive"


class WorkMode(str, Enum):
    REMOTE = "remote"
    HYBRID = "hybrid"
    ON_SITE = "on_site"


class JobStatus(str, Enum):
    DRAFT = "draft"
    PUBLISHED = "published"
    CLOSED = "closed"


class JobCreate(BaseModel):
    """
    Schema for posting a new Job.
    """
    company_id: str = Field(..., description="Target Company UUID")
    title: str = Field(..., min_length=3, max_length=255, description="Job position title")
    description: str = Field(..., min_length=10, description="Detailed job description")
    requirements: str | None = Field(default=None, description="Candidate requirements")
    responsibilities: str | None = Field(default=None, description="Job duties and responsibilities")
    skills: list[str] | None = Field(default=None, description="Required skills list")
    employment_type: EmploymentType = Field(default=EmploymentType.FULL_TIME, description="Employment type")
    experience_level: ExperienceLevel = Field(default=ExperienceLevel.MID, description="Required experience level")
    salary_min: int | None = Field(default=None, ge=0, description="Minimum salary")
    salary_max: int | None = Field(default=None, ge=0, description="Maximum salary")
    currency: str = Field(default="USD", max_length=10, description="Salary currency code")
    location: str = Field(..., min_length=2, max_length=255, description="Job location or primary city")
    work_mode: WorkMode = Field(default=WorkMode.ON_SITE, description="Work arrangement mode")
    openings: int = Field(default=1, ge=1, description="Number of open positions")
    application_deadline: datetime | None = Field(default=None, description="Application submission deadline")
    is_featured: bool = Field(default=False, description="Mark as featured job posting")

    @model_validator(mode="after")
    def validate_salary_range(self) -> "JobCreate":
        if self.salary_min is not None and self.salary_max is not None:
            if self.salary_max < self.salary_min:
                raise ValueError("salary_max must be greater than or equal to salary_min.")
        return self


class JobUpdate(BaseModel):
    """
    Schema for updating an existing Job.
    All fields are optional for partial updates.
    """
    title: str | None = Field(default=None, min_length=3, max_length=255)
    description: str | None = Field(default=None, min_length=10)
    requirements: str | None = None
    responsibilities: str | None = None
    skills: list[str] | None = None
    employment_type: EmploymentType | None = None
    experience_level: ExperienceLevel | None = None
    salary_min: int | None = Field(default=None, ge=0)
    salary_max: int | None = Field(default=None, ge=0)
    currency: str | None = Field(default=None, max_length=10)
    location: str | None = Field(default=None, min_length=2, max_length=255)
    work_mode: WorkMode | None = None
    openings: int | None = Field(default=None, ge=1)
    application_deadline: datetime | None = None
    is_featured: bool | None = None
    status: JobStatus | None = None

    @model_validator(mode="after")
    def validate_salary_range(self) -> "JobUpdate":
        if self.salary_min is not None and self.salary_max is not None:
            if self.salary_max < self.salary_min:
                raise ValueError("salary_max must be greater than or equal to salary_min.")
        return self


class JobStatusUpdate(BaseModel):
    """
    Schema for updating job lifecycle status (publish, close, reopen).
    """
    status: JobStatus = Field(..., description="Target status (published, closed, draft)")


class JobResponse(BaseModel):
    """
    Serialized Job output payload.
    """
    id: str
    company_id: str
    recruiter_id: str
    title: str
    description: str
    requirements: str | None = None
    responsibilities: str | None = None
    skills: list[str] | None = None
    employment_type: str
    experience_level: str
    salary_min: int | None = None
    salary_max: int | None = None
    currency: str
    location: str
    work_mode: str
    openings: int
    application_deadline: datetime | None = None
    status: str
    is_featured: bool
    views_count: int
    applications_count: int
    created_at: datetime
    updated_at: datetime
    company: CompanyResponse | None = None
    recruiter: UserResponse | None = None

    model_config = ConfigDict(from_attributes=True)


class PaginatedJobResponse(BaseModel):
    """
    Paginated result wrapper for Job list/search queries.
    """
    items: list[JobResponse]
    total: int
    page: int
    size: int
    pages: int
