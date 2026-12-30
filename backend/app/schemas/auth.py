"""
Authentication Schemas

Pydantic v2 schemas for authenticating users, generating/refreshing JWT tokens,
and parsing token payloads.
"""

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.user import UserRole
from app.schemas.user import UserResponse


class LoginRequest(BaseModel):
    """
    Schema for user authentication request (email + password).
    """
    email: EmailStr = Field(..., description="User's registered email address")
    password: str = Field(..., min_length=6, description="User password")


class TokenResponse(BaseModel):
    """
    Schema returned upon successful authentication or token refresh.
    Includes both short-lived access_token and long-lived refresh_token.
    """
    access_token: str = Field(..., description="JWT short-lived access token")
    refresh_token: str = Field(..., description="JWT long-lived refresh token")
    token_type: str = Field(default="bearer", description="Token scheme (always 'bearer')")
    user: UserResponse = Field(..., description="Authenticated user details")

    model_config = ConfigDict(from_attributes=True)


class RefreshTokenRequest(BaseModel):
    """
    Schema for refreshing an expired access token using a valid refresh token.
    """
    refresh_token: str = Field(..., description="Valid JWT refresh token")


class TokenPayload(BaseModel):
    """
    Internal schema representing claims parsed from a verified JWT token.
    """
    sub: str | None = Field(default=None, description="User ID subject claim")
    email: EmailStr | None = Field(default=None, description="User email claim")
    role: UserRole | None = Field(default=None, description="User role claim")
    type: str | None = Field(default=None, description="Token type scope ('access' or 'refresh')")
    exp: int | None = Field(default=None, description="Expiration UNIX timestamp")

    model_config = ConfigDict(from_attributes=True)


class ChangePasswordRequest(BaseModel):
    """
    Schema for updating a user's password.
    """
    current_password: str = Field(..., description="The user's current password")
    new_password: str = Field(..., min_length=8, description="The user's new password (minimum 8 characters)")


class LogoutRequest(BaseModel):
    refresh_token: str | None = None
    all_sessions: bool = False


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    reset_token: str = Field(..., min_length=6)
    new_password: str = Field(..., min_length=8, max_length=72)

