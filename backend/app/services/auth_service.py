"""
Authentication Service

Handles authentication business logic, credential verification,
refresh token rotation with reuse detection, session revocation, and password reset.
"""

from datetime import datetime, timedelta, timezone
import hashlib
import secrets
from fastapi import HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    verify_password,
    hash_password,
)
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.auth import (
    LoginRequest,
    ResetPasswordRequest,
    TokenResponse,
    ChangePasswordRequest,
)
from app.schemas.user import UserResponse
from app.services.settings_service import SettingsService


class AuthService:
    """
    Business logic layer for authentication operations.
    """

    def __init__(self, user_repo: UserRepository | None = None):
        self.user_repo = user_repo or UserRepository()
        self.settings_svc = SettingsService()

    @staticmethod
    def _extract_client_meta(request: Request | None) -> tuple[str, str]:
        if not request:
            return "127.0.0.1", "Web Browser"
        forwarded = request.headers.get("x-forwarded-for")
        ip = forwarded.split(",")[0].strip() if forwarded else (
            request.client.host if request.client and request.client.host else "127.0.0.1"
        )
        ua = (request.headers.get("user-agent") or "Web Browser").strip()[:180]
        return ip, ua

    async def authenticate_user(
        self,
        db: AsyncSession,
        email: str,
        password: str
    ) -> User:
        """
        Verifies user credentials (email & password) against the database.
        Raises 401 on invalid credentials or 400 if inactive.
        """
        user = await self.user_repo.get_by_email(db, email=email)

        if not user or not verify_password(password, user.hashed_password):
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
        login_data: LoginRequest,
        request: Request | None = None,
    ) -> TokenResponse:
        """
        Authenticates user credentials, registers tracked refresh session, and returns JWT pair.
        """
        user = await self.authenticate_user(
            db=db,
            email=login_data.email,
            password=login_data.password
        )

        token_data = {
            "sub": str(user.id),
            "email": user.email,
            "role": user.role.value if hasattr(user.role, "value") else str(user.role),
        }

        access_token = create_access_token(data=token_data)
        refresh_token = create_refresh_token(data={"sub": str(user.id)})
        refresh_payload = decode_token(refresh_token) or {}
        refresh_jti = str(refresh_payload.get("jti") or "")

        ip_addr, user_agent = self._extract_client_meta(request)

        try:
            await self.settings_svc.record_login_event(
                db=db,
                user_id=str(user.id),
                device=user_agent,
                ip_address=ip_addr,
                location="Direct Connection",
                status="success"
            )
            if refresh_jti:
                await self.settings_svc.register_auth_session(
                    db=db,
                    user_id=str(user.id),
                    jti=refresh_jti,
                    device=user_agent,
                    ip_address=ip_addr,
                    location="Direct Connection",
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
                details=f"User {user.email} logged in from {ip_addr}",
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
        Validates Refresh Token JTI, enforces rotation & reuse detection, and issues fresh pair.
        """
        payload = decode_token(refresh_token_str)

        if not payload:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired refresh token",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if payload.get("type") != "refresh":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token type for refresh endpoint",
                headers={"WWW-Authenticate": "Bearer"},
            )

        user_id = payload.get("sub")
        old_jti = payload.get("jti")
        if not user_id or not old_jti:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token payload",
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

        token_data = {
            "sub": str(user.id),
            "email": user.email,
            "role": user.role.value if hasattr(user.role, "value") else str(user.role),
        }
        new_access_token = create_access_token(data=token_data)
        new_refresh_token = create_refresh_token(data={"sub": str(user.id)})
        new_jti = str((decode_token(new_refresh_token) or {}).get("jti") or "")

        rotation_status = await self.settings_svc.rotate_refresh_session(
            db=db,
            user_id=str(user.id),
            old_jti=str(old_jti),
            new_jti=new_jti,
        )

        if rotation_status == "reused":
            try:
                from app.services.audit_log_service import AuditLogService
                await AuditLogService().log_event(
                    db=db,
                    action="REFRESH_TOKEN_REUSE_DETECTED",
                    resource="Auth",
                    user_id=str(user.id),
                    user_email=user.email,
                    details="Replayed rotated refresh token; all active sessions revoked.",
                    status="FAILURE",
                )
            except Exception:
                pass
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Refresh token reuse detected. All active sessions have been revoked.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if rotation_status != "ok":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Refresh token has been revoked or is no longer active.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        return TokenResponse(
            access_token=new_access_token,
            refresh_token=new_refresh_token,
            token_type="bearer",
            user=UserResponse.model_validate(user)
        )

    async def logout(
        self,
        db: AsyncSession,
        user: User,
        refresh_token: str | None = None,
        all_sessions: bool = False,
    ) -> None:
        """Revokes the caller's refresh session (or all sessions) and audits the logout."""
        jti: str | None = None
        if refresh_token:
            payload = decode_token(refresh_token)
            if payload and str(payload.get("sub")) == str(user.id):
                jti = payload.get("jti")

        await self.settings_svc.revoke_session(
            db=db,
            user_id=str(user.id),
            jti=jti,
            all_sessions=all_sessions or not bool(jti),
        )

        try:
            from app.services.audit_log_service import AuditLogService
            await AuditLogService().log_event(
                db=db,
                action="USER_LOGOUT",
                resource="Auth",
                user_id=str(user.id),
                user_email=user.email,
                details="User signed out and refresh session revoked",
                status="SUCCESS",
            )
        except Exception:
            pass

    async def change_password(
        self,
        db: AsyncSession,
        user: User,
        data: ChangePasswordRequest
    ) -> None:
        """
        Changes user's password after verifying current password and revokes prior sessions.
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
        await self.settings_svc.revoke_session(db=db, user_id=str(user.id), all_sessions=True)

    async def request_password_reset(self, db: AsyncSession, email: str) -> str | None:
        """
        Stores a hashed 15-minute password reset token when user exists.
        API endpoint never discloses whether email exists (anti-enumeration).
        Returns raw token strictly for internal email/dispatcher integration.
        """
        user = await self.user_repo.get_by_email(db, email=email)
        if not user or not user.is_active:
            return None

        raw_token = secrets.token_urlsafe(24)
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        expires_at = (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()

        settings_obj = await self.settings_svc.get_or_create_settings(db, str(user.id))
        state = dict(settings_obj.onboarding_state or {})
        state["__pwd_reset"] = {"hash": token_hash, "expires_at": expires_at}
        settings_obj.onboarding_state = state
        flag_modified(settings_obj, "onboarding_state")
        await db.commit()
        return raw_token

    async def reset_password(self, db: AsyncSession, data: ResetPasswordRequest) -> None:
        """Validates time-limited reset token, updates password, and revokes all active sessions."""
        user = await self.user_repo.get_by_email(db, email=data.email)
        invalid_exc = HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset token."
        )
        if not user or not user.is_active:
            raise invalid_exc

        settings_obj = await self.settings_svc.get_or_create_settings(db, str(user.id))
        state = dict(settings_obj.onboarding_state or {})
        reset_entry = state.get("__pwd_reset") or {}
        expected_hash = reset_entry.get("hash")
        expires_iso = reset_entry.get("expires_at")
        if not expected_hash or not expires_iso:
            raise invalid_exc

        try:
            expires_dt = datetime.fromisoformat(expires_iso)
            if expires_dt.tzinfo is None:
                expires_dt = expires_dt.replace(tzinfo=timezone.utc)
        except Exception:
            raise invalid_exc

        if datetime.now(timezone.utc) > expires_dt:
            raise invalid_exc

        provided_hash = hashlib.sha256(data.reset_token.encode("utf-8")).hexdigest()
        if not secrets.compare_digest(expected_hash, provided_hash):
            raise invalid_exc

        hashed_pwd = hash_password(data.new_password)
        await self.user_repo.update(db, user, {"hashed_password": hashed_pwd})
        state.pop("__pwd_reset", None)
        settings_obj.onboarding_state = state
        flag_modified(settings_obj, "onboarding_state")
        await db.commit()
        await self.settings_svc.revoke_session(db=db, user_id=str(user.id), all_sessions=True)
