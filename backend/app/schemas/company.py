"""
Company Pydantic Schemas

Validates request payloads and formats response structures for Company endpoints.
"""

from datetime import datetime
import re

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class CompanyCreate(BaseModel):
    """
    Schema for creating a new Company.
    """
    name: str = Field(..., min_length=2, max_length=255, description="Unique company name")
    description: str | None = Field(default=None, description="Detailed company description")
    industry: str | None = Field(default=None, max_length=100, description="Industry sector")
    website: str | None = Field(default=None, max_length=255, description="Company website URL")
    email: EmailStr | None = Field(default=None, description="Official contact email")
    phone: str | None = Field(default=None, max_length=50, description="Contact phone number")
    logo_url: str | None = Field(default=None, max_length=500, description="Company logo image URL")
    company_size: str | None = Field(default=None, max_length=50, description="Employee size range (e.g., 11-50)")
    location: str | None = Field(default=None, max_length=255, description="Headquarters location")
    founded_year: int | None = Field(default=None, ge=1800, le=2100, description="Year company was founded")
    linkedin_url: str | None = Field(default=None, max_length=255, description="LinkedIn company profile URL")

    @field_validator("website", "linkedin_url", "logo_url")
    @classmethod
    def validate_url_format(cls, v: str | None) -> str | None:
        if v is not None and v.strip():
            v = v.strip()
            url_pattern = re.compile(
                r"^(https?://)?"  # http:// or https://
                r"(?:(?:[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?\.)+[A-Z]{2,6}\.?|"  # domain...
                r"localhost|"  # localhost...
                r"\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})"  # ...or ip
                r"(?::\d+)?"  # optional port
                r"(?:/?|[/?]\S+)$", re.IGNORECASE
            )
            if not url_pattern.match(v):
                raise ValueError("Invalid URL format. Must be a valid HTTP/HTTPS URL.")
        return v

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str | None) -> str | None:
        if v is not None and v.strip():
            v = v.strip()
            phone_pattern = re.compile(r"^\+?[0-9\s\-\(\)\.]{7,25}$")
            if not phone_pattern.match(v):
                raise ValueError("Invalid phone number format.")
        return v


class CompanyUpdate(BaseModel):
    """
    Schema for updating an existing Company.
    All fields are optional for partial updates.
    """
    name: str | None = Field(default=None, min_length=2, max_length=255)
    description: str | None = None
    industry: str | None = Field(default=None, max_length=100)
    website: str | None = Field(default=None, max_length=255)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=50)
    logo_url: str | None = Field(default=None, max_length=500)
    company_size: str | None = Field(default=None, max_length=50)
    location: str | None = Field(default=None, max_length=255)
    founded_year: int | None = Field(default=None, ge=1800, le=2100)
    linkedin_url: str | None = Field(default=None, max_length=255)
    status: str | None = Field(default=None, max_length=20)

    @field_validator("website", "linkedin_url", "logo_url")
    @classmethod
    def validate_url_format(cls, v: str | None) -> str | None:
        if v is not None and v.strip():
            v = v.strip()
            url_pattern = re.compile(
                r"^(https?://)?"
                r"(?:(?:[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?\.)+[A-Z]{2,6}\.?|"
                r"localhost|"
                r"\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})"
                r"(?::\d+)?"
                r"(?:/?|[/?]\S+)$", re.IGNORECASE
            )
            if not url_pattern.match(v):
                raise ValueError("Invalid URL format. Must be a valid HTTP/HTTPS URL.")
        return v

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str | None) -> str | None:
        if v is not None and v.strip():
            v = v.strip()
            phone_pattern = re.compile(r"^\+?[0-9\s\-\(\)\.]{7,25}$")
            if not phone_pattern.match(v):
                raise ValueError("Invalid phone number format.")
        return v


class CompanyResponse(BaseModel):
    """
    Schema for serialized Company output responses.
    """
    id: str
    name: str
    description: str | None = None
    industry: str | None = None
    website: str | None = None
    email: str | None = None
    phone: str | None = None
    logo_url: str | None = None
    company_size: str | None = None
    location: str | None = None
    founded_year: int | None = None
    linkedin_url: str | None = None
    status: str
    created_by: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PaginatedCompanyResponse(BaseModel):
    """
    Paginated result wrapper for Company list endpoints.
    """
    items: list[CompanyResponse]
    total: int
    page: int
    size: int
    pages: int
