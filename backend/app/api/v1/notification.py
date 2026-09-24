"""
Notification API Endpoints
"""

from typing import Any
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.session import get_db
from app.dependencies.auth import get_current_active_user
from app.models.user import User
from app.schemas.notification import PaginatedNotificationResponse
from app.services.notification_service import NotificationService

router = APIRouter(prefix="/notifications", tags=["Notifications"])
notification_service = NotificationService()


@router.get(
    "/me",
    response_model=PaginatedNotificationResponse,
    status_code=status.HTTP_200_OK,
    summary="Get User Notifications",
)
async def get_my_notifications(
    page: int = Query(default=1, ge=1),
    size: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> PaginatedNotificationResponse:
    return await notification_service.get_user_notifications(
        db=db, user_id=current_user.id, page=page, size=size
    )


@router.patch(
    "/{notification_id}/read",
    status_code=status.HTTP_200_OK,
    summary="Mark Single Notification as Read",
)
async def mark_notification_read(
    notification_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> dict[str, str]:
    success = await notification_service.mark_read(
        db=db, notification_id=notification_id, user_id=current_user.id
    )
    return {"status": "success" if success else "not_found"}


@router.patch(
    "/read-all",
    status_code=status.HTTP_200_OK,
    summary="Mark All Notifications as Read",
)
async def mark_all_notifications_read(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> dict[str, Any]:
    count = await notification_service.mark_all_read(db=db, user_id=current_user.id)
    return {"status": "success", "count": count}
