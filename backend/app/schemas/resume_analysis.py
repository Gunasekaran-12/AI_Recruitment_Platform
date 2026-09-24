"""
Resume Analysis Pydantic Schemas

Validates requests and formats responses for AI resume parsing, candidate matching,
ATS scoring, and feedback generation.
"""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class EducationItem(BaseModel):
    degree: str | None = Field(default=None, description="Degree or qualification name")
    institution: str | None = Field(default=None, description="University or school")
    year: str | None = Field(default=None, description="Graduation year or date range")
    field: str | None = Field(default=None, description="Field of study or major")


class ExperienceItem(BaseModel):
    title: str | None = Field(default=None, description="Job title")
    company: str | None = Field(default=None, description="Company name")
    duration: str | None = Field(default=None, description="Duration worked")
    responsibilities: list[str] | None = Field(default=None, description="Key responsibilities")


class ProjectItem(BaseModel):
    title: str | None = Field(default=None, description="Project title")
    description: str | None = Field(default=None, description="Summary")
    technologies: list[str] | None = Field(default=None, description="Tech stack used")


class ResumeParseRequest(BaseModel):
    resume_id: str = Field(..., description="Target Resume UUID to parse")
    force_reparse: bool = Field(default=False, description="Force re-parsing ignoring cache")


class JobMatchRequest(BaseModel):
    job_id: str = Field(..., description="Job posting UUID")
    resume_id: str | None = Field(default=None, description="Resume UUID to evaluate against job")


class ATSScoreRequest(BaseModel):
    resume_id: str = Field(..., description="Resume UUID")
    target_role: str | None = Field(default=None, description="Optional target position title")


class ResumeFeedbackRequest(BaseModel):
    resume_id: str = Field(..., description="Resume UUID")


class ResumeAnalysisResponse(BaseModel):
    """
    Structured ORM Response payload containing extracted resume analytics.
    """
    id: str
    resume_id: str
    extracted_skills: list[str] | None = None
    extracted_education: list[dict[str, Any]] | None = None
    extracted_experience: list[dict[str, Any]] | None = None
    extracted_projects: list[dict[str, Any]] | None = None
    extracted_certifications: list[str] | None = None
    extracted_languages: list[str] | None = None
    total_experience: float
    ats_score: int
    match_score: int
    ai_summary: str | None = None
    ai_feedback: dict[str, Any] | None = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class JobMatchResponse(BaseModel):
    """
    Evaluation matching output comparing a candidate's resume to a job position.
    """
    job_id: str
    candidate_id: str | None = None
    resume_id: str | None = None
    match_percentage: float = Field(..., description="Calculated match percentage (0.0 to 100.0%)")
    matching_skills: list[str] = Field(default_factory=list, description="Skills shared by candidate and job")
    missing_skills: list[str] = Field(default_factory=list, description="Job required skills missing from candidate resume")
    experience_match: bool = Field(default=True, description="Whether candidate meets experience level requirements")
    candidate_ranking_score: float = Field(..., description="Weighted candidate ranking score")
    recommendation: str = Field(..., description="AI generated match recommendation summary")
