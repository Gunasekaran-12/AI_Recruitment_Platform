"""
Authentication Service

Handles authentication business logic, credential verification,
and token generation/refreshing.
"""

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    verify_password,
    hash_password,
)
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.auth import LoginRequest, TokenResponse, ChangePasswordRequest
from app.schemas.user import UserResponse


class AuthService:
    """
    Business logic layer for authentication operations.
    """

    def __init__(self, user_repo: UserRepository | None = None):
        self.user_repo = user_repo or UserRepository()

    async def authenticate_user(
        self,
        db: AsyncSession,
        email: str,
        password: str
    ) -> User:
        """
        Verifies user credentials (email & password) against the database.
        
        Raises:
            HTTPException 401: If email is not found, password is invalid, or account is inactive.
        """
        user = await self.user_repo.get_by_email(db, email=email)
        
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect email or password",
                headers={"WWW-Authenticate": "Bearer"},
            )
            
        if not verify_password(password, user.hashed_password):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect email or password",
                headers={"WWW-Authenticate": "Bearer"},
            )
            
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Inactive user account. Please contact support.",
            )
            
        return user

    async def login(
        self,
        db: AsyncSession,
        login_data: LoginRequest
    ) -> TokenResponse:
        """
        Authenticates user credentials and returns JWT access + refresh tokens.
        """
        user = await self.authenticate_user(
            db=db,
            email=login_data.email,
            password=login_data.password
        )
        
        # Claims embedded in access token
        token_data = {
            "sub": str(user.id),
            "email": user.email,
            "role": user.role.value if hasattr(user.role, "value") else str(user.role),
        }
        
        access_token = create_access_token(data=token_data)
        refresh_token = create_refresh_token(data={"sub": str(user.id)})
        
        # Record login history & audit log event
        try:
            from app.services.settings_service import SettingsService
            settings_svc = SettingsService()
            await settings_svc.record_login_event(
                db=db,
                user_id=str(user.id),
                device="Web Browser",
                ip_address="127.0.0.1",
                location="San Francisco, CA",
                status="success"
            )
        except Exception:
            pass

        try:
            from app.services.audit_log_service import AuditLogService
            await AuditLogService().log_event(
                db=db,
                action="USER_LOGIN",
                resource="Auth",
                user_id=str(user.id),
                user_email=user.email,
                details=f"User {user.email} logged in successfully",
                status="SUCCESS"
            )
        except Exception:
            pass

        return TokenResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            user=UserResponse.model_validate(user)
        )

    async def refresh_access_token(
        self,
        db: AsyncSession,
        refresh_token_str: str
    ) -> TokenResponse:
        """
        Validates a Refresh Token and generates a new Access Token + Refresh Token (Rotation).
        """
        payload = decode_token(refresh_token_str)
        
        if not payload:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired refresh token",
                headers={"WWW-Authenticate": "Bearer"},
            )
            
        token_type = payload.get("type")
        if token_type != "refresh":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token type for refresh endpoint",
                headers={"WWW-Authenticate": "Bearer"},
            )
            
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token payload: missing subject",
                headers={"WWW-Authenticate": "Bearer"},
            )
            
        user = await self.user_repo.get_by_id(db, user_id=user_id)
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User associated with token no longer exists",
                headers={"WWW-Authenticate": "Bearer"},
            )
            
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Inactive user account",
            )
            
        # Generate fresh token set (Token Rotation)
        token_data = {
            "sub": str(user.id),
            "email": user.email,
            "role": user.role.value if hasattr(user.role, "value") else str(user.role),
        }
        
        new_access_token = create_access_token(data=token_data)
        new_refresh_token = create_refresh_token(data={"sub": str(user.id)})
        
        return TokenResponse(
            access_token=new_access_token,
            refresh_token=new_refresh_token,
            token_type="bearer",
            user=UserResponse.model_validate(user)
        )

    async def change_password(
        self,
        db: AsyncSession,
        user: User,
        data: ChangePasswordRequest
    ) -> None:
        """
        Changes user's password after verifying the current password.
        """
        if not verify_password(data.current_password, user.hashed_password):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Incorrect current password"
            )
        
        if len(data.new_password.encode("utf-8")) > 72:
            raise ValueError(
                "Password is too long. Maximum 72 characters allowed."
            )
            
        hashed_pwd = hash_password(data.new_password)
        await self.user_repo.update(db, user, {"hashed_password": hashed_pwd})

