"""
User API Routes
"""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.rate_limit import enforce_auth_rate_limit

from app.dependencies.auth import get_current_active_user, require_admin
from app.database.session import get_db
from app.models.user import User
from app.schemas.user import (
    PaginatedUserResponse,
    UserCreate,
    UserResponse,
    UserStatusUpdate,
    UserUpdate,
)
from app.services.user_service import UserService

router = APIRouter(
    prefix="/users",
    tags=["Users"]
)

user_service = UserService()


# ==========================================================
# List / Search Users (Admin Only Endpoint)
# ==========================================================

@router.get(
    "",
    response_model=PaginatedUserResponse,
    summary="List & Search Users (Admin Only)",
    description="Returns paginated platform users with filtering by role and status. Requires Admin role."
)
@router.get(
    "/",
    response_model=PaginatedUserResponse,
    include_in_schema=False
)
async def list_users(
    page: int = Query(default=1, ge=1, description="Page number"),
    size: int = Query(default=10, ge=1, le=100, description="Items per page"),
    search: str | None = Query(default=None, description="Search term for name or email"),
    role: str | None = Query(default=None, description="Filter by role (admin, recruiter, candidate)"),
    status: str | None = Query(default=None, description="Filter by status (active, suspended)"),
    sort: str = Query(default="created_at", description="Sort field"),
    order: str = Query(default="desc", pattern="^(asc|desc)$", description="Sort order"),
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(require_admin)
) -> PaginatedUserResponse:
    users, total = await user_service.list_users(
        db, page=page, size=size, search=search, role=role, status=status, sort=sort, order=order
    )
    pages = (total + size - 1) // size if total > 0 else 1
    return PaginatedUserResponse(
        items=users,
        total=total,
        page=page,
        size=size,
        pages=pages
    )


# ==========================================================
# Create / Register User (Public Endpoint)
# ==========================================================

@router.post(
    "",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_auth_rate_limit)],
    summary="Register New User Account",
    description="Public registration endpoint for Candidates and Recruiters. Privileged roles cannot be self-assigned."
)
@router.post(
    "/",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_auth_rate_limit)],
    include_in_schema=False
)
async def create_user(
    user_data: UserCreate,
    db: AsyncSession = Depends(get_db)
):
    requested_role = (user_data.role.value if hasattr(user_data.role, "value") else str(user_data.role)).lower()
    if requested_role not in ["candidate", "recruiter"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Public registration only permits 'candidate' or 'recruiter' roles."
        )
    try:
        user = await user_service.create_user(db, user_data)
        return user
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )


@router.post(
    "/admin-create",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create User With Any Role (Admin Only)",
    description="Allows Administrators to provision Admin, HR Manager, Hiring Manager, Recruiter, or Candidate accounts."
)
async def admin_create_user(
    user_data: UserCreate,
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        user = await user_service.create_user(db, user_data)
        return user
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )


# ==========================================================
# Get User By ID (Protected Endpoint - Self or Privileged Staff)
# ==========================================================

@router.get(
    "/{user_id}",
    response_model=UserResponse,
    summary="Get User Details by ID",
    description="Protected endpoint. Requires ownership or staff/admin privileges."
)
async def get_user(
    user_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    role_str = (current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)).lower()
    if str(current_user.id) != str(user_id) and role_str not in ["admin", "recruiter", "hr_manager", "hiring_manager"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to inspect another user's account."
        )
    user = await user_service.get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    return user


# ==========================================================
# Suspend / Activate User (Admin Only Endpoint)
# ==========================================================

@router.patch(
    "/{user_id}/status",
    response_model=UserResponse,
    summary="Suspend / Activate User (Admin Only)",
    description="Updates user account active status (is_active). Requires Admin role."
)
@router.put(
    "/{user_id}/status",
    response_model=UserResponse,
    summary="Suspend / Activate User (Admin Only)",
    description="Updates user account active status (is_active). Requires Admin role."
)
async def update_user_status(
    user_id: str,
    status_data: UserStatusUpdate,
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(require_admin)
) -> UserResponse:
    user = await user_service.update_user_status(db, user_id, status_data.is_active)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    # Log audit event
    action_name = "USER_ACTIVATED" if status_data.is_active else "USER_SUSPENDED"
    try:
        from app.services.audit_log_service import AuditLogService
        await AuditLogService().log_event(
            db,
            action=action_name,
            resource="User",
            user_id=admin_user.id,
            user_email=admin_user.email,
            details=f"Admin {admin_user.email} set active={status_data.is_active} for user {user.email} (ID: {user.id})",
            status="SUCCESS"
        )
    except Exception as e:
        print("Failed logging audit event:", e)

    return user


@router.patch(
    "/{user_id}",
    response_model=UserResponse,
    summary="Update User Profile",
    description="Updates first name and last name of the user."
)
@router.put(
    "/{user_id}",
    response_model=UserResponse,
    summary="Update User Profile",
    description="Updates first name and last name of the user."
)
async def update_user(
    user_id: str,
    user_data: UserUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> UserResponse:
    # Security check: User can only update their own profile, unless they are admin
    curr_role = (current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)).lower()
    if str(current_user.id) != str(user_id) and curr_role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to update this user."
        )
    user = await user_service.update_user(db, user_id, user_data)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    return user