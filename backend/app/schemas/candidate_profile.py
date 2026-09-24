"""
Candidate Profile Pydantic Schemas

Validates requests and formats responses for candidate profile CRUD operations,
preferences, and search functionality.
"""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class CandidateProfileCreate(BaseModel):
    """
    Schema for creating a new candidate profile.
    """
    headline: str | None = Field(default=None, max_length=255, description="Professional headline")
    bio: str | None = Field(default=None, description="Professional summary / about")
    preferred_roles: list[str] | None = Field(default=None, description="List of desired job titles")
    preferred_locations: list[str] | None = Field(default=None, description="List of desired work locations")
    preferred_work_mode: str | None = Field(default=None, description="remote / on_site / hybrid")
    preferred_salary_min: int | None = Field(default=None, ge=0, description="Minimum desired salary")
    preferred_salary_max: int | None = Field(default=None, ge=0, description="Maximum desired salary")
    preferred_currency: str = Field(default="USD", max_length=10, description="Currency code")
    total_experience_years: float = Field(default=0.0, ge=0.0, description="Total years of experience")
    availability_status: str = Field(default="available", description="available / not_looking / open_to_offers")


class CandidateProfileUpdate(BaseModel):
    """
    Schema for updating candidate profile. All fields optional for PATCH.
    """
    headline: str | None = Field(default=None, max_length=255)
    bio: str | None = Field(default=None)
    preferred_roles: list[str] | None = Field(default=None)
    preferred_locations: list[str] | None = Field(default=None)
    preferred_work_mode: str | None = Field(default=None)
    preferred_salary_min: int | None = Field(default=None, ge=0)
    preferred_salary_max: int | None = Field(default=None, ge=0)
    preferred_currency: str | None = Field(default=None, max_length=10)
    total_experience_years: float | None = Field(default=None, ge=0.0)
    availability_status: str | None = Field(default=None)


from app.schemas.user import UserResponse


class CandidateProfileResponse(BaseModel):
    """
    Serialized output schema for CandidateProfile.
    """
    id: str
    candidate_id: str
    headline: str | None = None
    bio: str | None = None
    preferred_roles: list[str] | None = None
    preferred_locations: list[str] | None = None
    preferred_work_mode: str | None = None
    preferred_salary_min: int | None = None
    preferred_salary_max: int | None = None
    preferred_currency: str = "USD"
    total_experience_years: float = 0.0
    availability_status: str = "available"
    profile_completeness: int = 0
    created_at: datetime
    updated_at: datetime
    candidate: UserResponse | None = None

    model_config = ConfigDict(from_attributes=True)


class CandidateSearchRequest(BaseModel):
    """
    Query parameters for searching candidates by preferences.
    """
    roles: list[str] | None = Field(default=None, description="Filter by preferred roles")
    locations: list[str] | None = Field(default=None, description="Filter by preferred locations")
    work_mode: str | None = Field(default=None, description="Filter by work mode")
    min_experience: float | None = Field(default=None, ge=0.0, description="Minimum experience years")
    max_experience: float | None = Field(default=None, ge=0.0, description="Maximum experience years")
    availability_status: str | None = Field(default=None, description="Filter by availability")
    page: int = Field(default=1, ge=1, description="Page number")
    size: int = Field(default=20, ge=1, le=100, description="Results per page")


class CandidateMatchResponse(BaseModel):
    """
    Detailed candidate-job match response with breakdown scores.
    """
    id: str
    candidate_id: str
    job_id: str
    resume_id: str | None = None
    match_score: float = Field(description="Overall weighted match score (0-100)")
    skill_score: float = Field(default=0.0, description="Skill overlap score (0-100)")
    semantic_score: float = Field(default=0.0, description="Semantic similarity score (0-100)")
    experience_score: float = Field(default=0.0, description="Experience match score (0-100)")
    matched_skills: list[str] = Field(default_factory=list)
    missing_skills: list[str] = Field(default_factory=list)
    experience_match: bool = True
    recommendation: str | None = None
    is_shortlisted: bool = False
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CandidateRankingResponse(BaseModel):
    """
    Recruiter-facing ranked candidate summary for a specific job posting.
    """
    candidate_id: str
    name: str
    email: str
    headline: str | None = None
    resume_score: int = 0
    match_score: float = 0.0
    skill_score: float = 0.0
    semantic_score: float = 0.0
    experience_score: float = 0.0
    matched_skills: list[str] = Field(default_factory=list)
    missing_skills: list[str] = Field(default_factory=list)
    experience_match: bool = True
    recommendation: str | None = None
    is_shortlisted: bool = False
    skills: list[str] = Field(default_factory=list)


class RecommendationResponse(BaseModel):
    """
    Candidate-facing job recommendation result.
    """
    job_id: str
    title: str
    company: str
    location: str
    experience_level: str | None = None
    work_mode: str | None = None
    salary_min: int | None = None
    salary_max: int | None = None
    match_score: float = 0.0
    matched_skills: list[str] = Field(default_factory=list)
    missing_skills: list[str] = Field(default_factory=list)
    recommendation: str | None = None


class BatchMatchRequest(BaseModel):
    """
    Request body for batch matching all candidates against a job.
    """
    job_id: str = Field(..., description="Job UUID to match candidates against")
    limit: int = Field(default=50, ge=1, le=200, description="Maximum candidates to evaluate")
