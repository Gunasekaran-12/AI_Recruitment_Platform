"""
Authentication Endpoints

API routes for user login, token refresh, current user profile, and logout.
"""

from fastapi import APIRouter, Body, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.rate_limit import enforce_auth_rate_limit

from app.dependencies.auth import get_current_active_user
from app.database.session import get_db
from app.models.user import User
from app.schemas.auth import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    LogoutRequest,
    RefreshTokenRequest,
    ResetPasswordRequest,
    TokenResponse,
)
from app.schemas.user import UserResponse
from app.services.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["Authentication"])

auth_service = AuthService()


@router.post(
    "/login",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    dependencies=[Depends(enforce_auth_rate_limit)],
    summary="Authenticate User & Obtain JWT Tokens",
    description="Verifies user credentials (email & password) and returns Access + Refresh tokens."
)
async def login(
    login_data: LoginRequest,
    request: Request,
    db: AsyncSession = Depends(get_db)
) -> TokenResponse:
    """
    User Login Endpoint.
    """
    return await auth_service.login(db=db, login_data=login_data, request=request)


@router.post(
    "/refresh",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Refresh Expired Access Token",
    description="Validates a Refresh Token and generates a new Access + Refresh Token pair."
)
async def refresh_token(
    refresh_data: RefreshTokenRequest,
    db: AsyncSession = Depends(get_db)
) -> TokenResponse:
    """
    Token Refresh Endpoint (Token Rotation).
    """
    return await auth_service.refresh_access_token(
        db=db,
        refresh_token_str=refresh_data.refresh_token
    )


from sqlalchemy import select
from app.models.company import Company
from app.models.candidate_profile import CandidateProfile

@router.get(
    "/me",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Current Logged-in User Profile",
    description="Returns the profile information of the currently authenticated user."
)
async def get_me(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> UserResponse:
    """
    Protected Endpoint: Get current user profile.
    """
    user_role = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
    company_name = None
    profile_completeness = None
    availability_status = None
    avatar_url = None

    if user_role == "candidate":
        q = select(CandidateProfile).where(CandidateProfile.candidate_id == current_user.id)
        res = await db.execute(q)
        profile = res.scalar_one_or_none()
        if profile:
            profile_completeness = profile.profile_completeness
            availability_status = profile.availability_status
    elif user_role == "recruiter":
        q = select(Company).where(Company.created_by == current_user.id, Company.deleted_at.is_(None)).order_by(Company.created_at.desc()).limit(1)
        res = await db.execute(q)
        company = res.scalars().first()
        if company:
            company_name = company.name
            avatar_url = company.logo_url
            availability_status = "hiring" if company.status == "active" else "not_hiring"
    elif user_role == "hr_manager":
        availability_status = "hr_manager"
    elif user_role == "hiring_manager":
        availability_status = "hiring_manager"
    elif user_role == "admin":
        availability_status = "administrator"

    return UserResponse(
        id=str(current_user.id),
        email=current_user.email,
        first_name=current_user.first_name,
        last_name=current_user.last_name,
        role=current_user.role,
        is_active=current_user.is_active,
        is_verified=current_user.is_verified,
        created_at=current_user.created_at,
        company_name=company_name,
        profile_completeness=profile_completeness,
        availability_status=availability_status,
        avatar_url=avatar_url
    )


@router.post(
    "/logout",
    status_code=status.HTTP_200_OK,
    summary="Logout User",
    description="Revokes refresh session on server and instructs client to clear stored tokens."
)
async def logout(
    logout_data: LogoutRequest | None = Body(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> dict[str, str]:
    """
    User Logout Endpoint.
    """
    await auth_service.logout(
        db=db,
        user=current_user,
        refresh_token=logout_data.refresh_token if logout_data else None,
        all_sessions=bool(logout_data.all_sessions) if logout_data else False,
    )
    return {
        "status": "success",
        "message": "Successfully logged out and session revoked."
    }


@router.post(
    "/forgot-password",
    status_code=status.HTTP_200_OK,
    dependencies=[Depends(enforce_auth_rate_limit)],
    summary="Request Password Reset",
    description="Processes a password reset request with constant anti-enumeration response."
)
async def forgot_password(
    payload: ForgotPasswordRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    await auth_service.request_password_reset(db=db, email=payload.email)
    return {
        "status": "success",
        "message": "If an active account exists for that email, reset instructions have been processed."
    }


@router.post(
    "/reset-password",
    status_code=status.HTTP_200_OK,
    dependencies=[Depends(enforce_auth_rate_limit)],
    summary="Reset Password With Token",
    description="Resets user password using a verified short-lived reset token and revokes sessions."
)
async def reset_password(
    payload: ResetPasswordRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    await auth_service.reset_password(db=db, data=payload)
    return {
        "status": "success",
        "message": "Password has been reset successfully. Please sign in with your new password."
    }


@router.patch(
    "/change-password",
    status_code=status.HTTP_200_OK,
    summary="Change User Password",
    description="Updates the authenticated user's password after validating the current password."
)
async def change_password(
    data: ChangePasswordRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> dict[str, str]:
    """
    Change Password Endpoint.
    """
    try:
        await auth_service.change_password(db=db, user=current_user, data=data)
        return {
            "status": "success",
            "message": "Password changed successfully."
        }
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

