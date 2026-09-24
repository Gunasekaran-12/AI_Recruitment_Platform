"""
Resume Pydantic Schemas

Validates request payloads and formats response structures for Resume endpoints.
"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ResumeUpdate(BaseModel):
    """
    Schema for updating resume details (original file name, default status).
    """
    original_file_name: str | None = Field(default=None, min_length=2, max_length=255, description="Rename file displayed name")
    is_default: bool | None = Field(default=None, description="Mark as primary default resume")


class ResumeResponse(BaseModel):
    """
    Serialized output schema for Resume metadata.
    """
    id: str
    candidate_id: str
    file_name: str
    original_file_name: str
    file_url: str
    file_size: int
    file_type: str
    extracted_text: str | None = None
    status: str = "uploaded"
    resume_version: int
    is_default: bool
    upload_source: str
    uploaded_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PaginatedResumeResponse(BaseModel):
    """
    Paginated result wrapper for Candidate resumes.
    """
    items: list[ResumeResponse]
    total: int
    page: int
    size: int
    pages: int
