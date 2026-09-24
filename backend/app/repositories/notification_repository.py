"""
Notification Data Repository
"""

from typing import Sequence
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.notification import Notification


class NotificationRepository:
    """
    CRUD repository for Notifications table.
    """

    async def create(self, db: AsyncSession, data: dict) -> Notification:
        notification = Notification(**data)
        db.add(notification)
        await db.commit()
        await db.refresh(notification)
        return notification

    async def create_batch(self, db: AsyncSession, notifications_data: list[dict]) -> None:
        if not notifications_data:
            return
        notifications = [Notification(**data) for data in notifications_data]
        db.add_all(notifications)
        await db.commit()

    async def list_by_user(
        self,
        db: AsyncSession,
        user_id: str,
        page: int = 1,
        size: int = 20,
    ) -> tuple[Sequence[Notification], int, int]:
        offset = (page - 1) * size

        query = (
            select(Notification)
            .where(Notification.user_id == user_id)
            .order_by(Notification.created_at.desc())
            .offset(offset)
            .limit(size)
        )
        result = await db.execute(query)
        items = result.scalars().all()

        total_query = select(func.count(Notification.id)).where(Notification.user_id == user_id)
        total_res = await db.execute(total_query)
        total = total_res.scalar() or 0

        unread_query = select(func.count(Notification.id)).where(
            Notification.user_id == user_id,
            Notification.is_read.is_(False),
        )
        unread_res = await db.execute(unread_query)
        unread_count = unread_res.scalar() or 0

        return items, total, unread_count

    async def mark_as_read(self, db: AsyncSession, notification_id: str, user_id: str) -> bool:
        stmt = (
            update(Notification)
            .where(Notification.id == notification_id, Notification.user_id == user_id)
            .values(is_read=True)
        )
        result = await db.execute(stmt)
        await db.commit()
        return result.rowcount > 0

    async def mark_all_as_read(self, db: AsyncSession, user_id: str) -> int:
        stmt = (
            update(Notification)
            .where(Notification.user_id == user_id, Notification.is_read.is_(False))
            .values(is_read=True)
        )
        result = await db.execute(stmt)
        await db.commit()
        return result.rowcount
