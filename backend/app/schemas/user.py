"""
User Schemas

Used for validating API request and response data.
"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.user import UserRole


# ==========================
# Register User Request
# ==========================

class UserCreate(BaseModel):

    email: EmailStr

    password: str = Field(
        min_length=8
    )

    first_name: str

    last_name: str

    role: UserRole = UserRole.CANDIDATE



# ==========================
# Update User Request
# ==========================

class UserUpdate(BaseModel):

    first_name: str | None = None

    last_name: str | None = None

    company_name: str | None = None

    avatar_url: str | None = None



# ==========================
# User Response
# ==========================

class UserResponse(BaseModel):

    id: str

    email: EmailStr

    first_name: str

    last_name: str

    role: UserRole

    is_active: bool

    is_verified: bool
    created_at: datetime

    company_name: str | None = None
    profile_completeness: int | None = None
    availability_status: str | None = None
    avatar_url: str | None = None


    model_config = ConfigDict(from_attributes=True)


class UserStatusUpdate(BaseModel):
    is_active: bool


class PaginatedUserResponse(BaseModel):
    items: list[UserResponse]
    total: int
    page: int
    size: int
    pages: int