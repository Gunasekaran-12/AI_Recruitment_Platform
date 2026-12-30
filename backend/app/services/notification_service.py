"""
Notification Service Layer
"""

from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.notification_repository import NotificationRepository
from app.schemas.notification import NotificationCreate, NotificationResponse, PaginatedNotificationResponse


class NotificationService:
    def __init__(self, notification_repo: NotificationRepository | None = None):
        self.notification_repo = notification_repo or NotificationRepository()

    async def notify_user(
        self,
        db: AsyncSession,
        user_id: str,
        title: str,
        message: str,
        notification_type: str = "GENERAL",
        link: str | None = None,
    ) -> NotificationResponse:
        # Duplicate notification prevention: skip identical unread alert within 5 minutes
        from datetime import datetime, timedelta, timezone
        from sqlalchemy import select
        from app.models.notification import Notification

        cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=5)
        dup_stmt = (
            select(Notification)
            .where(
                Notification.user_id == user_id,
                Notification.type == notification_type,
                Notification.title == title,
                Notification.message == message,
                Notification.is_read.is_(False),
                Notification.created_at >= cutoff,
            )
            .limit(1)
        )
        dup_res = await db.execute(dup_stmt)
        existing = dup_res.scalars().first()
        if existing:
            return NotificationResponse.model_validate(existing)

        data = {
            "user_id": user_id,
            "title": title,
            "message": message,
            "type": notification_type,
            "link": link,
        }
        notification = await self.notification_repo.create(db, data)
        return NotificationResponse.model_validate(notification)

    async def notify_users_batch(
        self,
        db: AsyncSession,
        user_ids: list[str],
        title: str,
        message: str,
        notification_type: str = "GENERAL",
        link: str | None = None,
    ) -> None:
        if not user_ids:
            return
        notifications_data = [
            {
                "user_id": uid,
                "title": title,
                "message": message,
                "type": notification_type,
                "link": link,
            }
            for uid in set(user_ids)
        ]
        await self.notification_repo.create_batch(db, notifications_data)

    async def get_user_notifications(
        self,
        db: AsyncSession,
        user_id: str,
        page: int = 1,
        size: int = 20,
    ) -> PaginatedNotificationResponse:
        items, total, unread_count = await self.notification_repo.list_by_user(
            db, user_id=user_id, page=page, size=size
        )
        return PaginatedNotificationResponse(
            items=[NotificationResponse.model_validate(item) for item in items],
            total=total,
            page=page,
            size=size,
            unread_count=unread_count,
        )

    async def mark_read(self, db: AsyncSession, notification_id: str, user_id: str) -> bool:
        return await self.notification_repo.mark_as_read(db, notification_id=notification_id, user_id=user_id)

    async def mark_all_read(self, db: AsyncSession, user_id: str) -> int:
        return await self.notification_repo.mark_all_as_read(db, user_id=user_id)
