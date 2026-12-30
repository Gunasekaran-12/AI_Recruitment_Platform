"""
Authentication and Authorization Dependencies

Provides FastAPI dependencies for extracting Bearer JWT tokens, loading the 
current authenticated user, and enforcing role-based access control (RBAC).
"""

from collections.abc import Sequence

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import decode_token
from app.database.session import get_db
from app.models.user import User, UserRole
from app.repositories.user_repository import UserRepository

settings = get_settings()

# OAuth2 Password Bearer scheme for Swagger UI Authorization (required auth)
oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_PREFIX}/auth/login",
    auto_error=True
)

# OAuth2 scheme that does NOT raise 401 when token is missing (optional auth)
oauth2_scheme_optional = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_PREFIX}/auth/login",
    auto_error=False
)

user_repo = UserRepository()


async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db)
) -> User:
    """
    Extracts Bearer JWT from Authorization header, decodes it, and retrieves current User.
    
    Raises:
        HTTPException 401: If token is missing, invalid, expired, or user does not exist.
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    payload = decode_token(token)
    if not payload:
        raise credentials_exception
        
    token_type = payload.get("type")
    if token_type != "access":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token type: expected access token",
            headers={"WWW-Authenticate": "Bearer"},
        )
        
    user_id: str | None = payload.get("sub")
    if not user_id:
        raise credentials_exception
        
    user = await user_repo.get_by_id(db, user_id=user_id)
    if not user:
        raise credentials_exception
        
    return user


async def get_current_active_user(
    current_user: User = Depends(get_current_user)
) -> User:
    """
    Verifies that the current user account is active.
    
    Raises:
        HTTPException 400: If account is disabled/inactive.
    """
    if not current_user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Inactive user account"
        )
    return current_user


async def get_optional_user(
    token: str | None = Depends(oauth2_scheme_optional),
    db: AsyncSession = Depends(get_db)
) -> User | None:
    """
    Returns the current user if a valid Bearer token is provided,
    or None if the request is unauthenticated. Does NOT raise 401.

    Use this for public endpoints that benefit from knowing the caller's
    identity when available (e.g., job listings showing application status).
    """
    if not token:
        return None

    payload = decode_token(token)
    if not payload:
        return None

    if payload.get("type") != "access":
        return None

    user_id: str | None = payload.get("sub")
    if not user_id:
        return None

    user = await user_repo.get_by_id(db, user_id=user_id)
    return user


async def get_optional_active_user(
    user: User | None = Depends(get_optional_user)
) -> User | None:
    """
    Like get_optional_user but also verifies the account is active.
    Returns None for unauthenticated requests or inactive accounts.
    """
    if user is None:
        return None
    if not user.is_active:
        return None
    return user


class RoleChecker:
    """
    Reusable Dependency Class for Role-Based Access Control (RBAC).
    
    Usage:
        @router.get("/admin-dashboard", dependencies=[Depends(RoleChecker([UserRole.ADMIN]))])
    """
    def __init__(self, allowed_roles: Sequence[UserRole | str]):
        # Normalize roles to list of lowercased strings for comparison
        self.allowed_roles = [
            (r.value if isinstance(r, UserRole) else str(r)).lower() for r in allowed_roles
        ]

    def __call__(self, current_user: User = Depends(get_current_active_user)) -> User:
        user_role_str = (
            current_user.role.value
            if isinstance(current_user.role, UserRole)
            else str(current_user.role)
        ).lower()
        
        if user_role_str not in self.allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"User with role '{user_role_str}' is not authorized to access this resource."
            )
        return current_user


# Convenient shortcut dependencies for common roles
require_admin = RoleChecker([UserRole.ADMIN])
require_hr_manager = RoleChecker([UserRole.HR_MANAGER, UserRole.ADMIN])
require_hiring_manager = RoleChecker([UserRole.HIRING_MANAGER, UserRole.HR_MANAGER, UserRole.ADMIN])
require_recruiter = RoleChecker([UserRole.RECRUITER, UserRole.HR_MANAGER, UserRole.ADMIN])
require_hiring_team = RoleChecker([UserRole.RECRUITER, UserRole.HR_MANAGER, UserRole.HIRING_MANAGER, UserRole.ADMIN])
require_candidate = RoleChecker([UserRole.CANDIDATE, UserRole.ADMIN])

