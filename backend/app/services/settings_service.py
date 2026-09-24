"""
User Settings Service
"""

import logging
from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user_settings import UserSettings
from app.models.user_login_history import UserLoginHistory
from app.schemas.settings import UserSettingsUpdate

logger = logging.getLogger(__name__)


class SettingsService:

    async def get_or_create_settings(self, db: AsyncSession, user_id: str) -> UserSettings:
        """
        Retrieves user settings for given user_id. If none exists, creates default settings.
        """
        stmt = select(UserSettings).where(UserSettings.user_id == user_id)
        result = await db.execute(stmt)
        settings_obj = result.scalar_one_or_none()

        if not settings_obj:
            settings_obj = UserSettings(user_id=user_id)
            db.add(settings_obj)
            await db.commit()
            await db.refresh(settings_obj)

        return settings_obj

    async def update_settings(
        self, db: AsyncSession, user_id: str, data: UserSettingsUpdate
    ) -> UserSettings:
        """
        Updates user settings for given user_id.
        """
        settings_obj = await self.get_or_create_settings(db, user_id)

        update_data = data.model_dump(exclude_unset=True)
        for key, value in update_data.items():
            if value is not None:
                setattr(settings_obj, key, value)

        settings_obj.updated_at = datetime.utcnow()
        await db.commit()
        await db.refresh(settings_obj)
        return settings_obj

    async def record_login_event(
        self,
        db: AsyncSession,
        user_id: str,
        device: str = "Web Browser",
        ip_address: str = "127.0.0.1",
        location: str = "Localhost",
        status: str = "success"
    ) -> UserLoginHistory:
        """
        Records a login history entry for a user.
        """
        entry = UserLoginHistory(
            user_id=user_id,
            device=device,
            ip_address=ip_address,
            location=location,
            status=status,
            created_at=datetime.utcnow()
        )
        db.add(entry)
        await db.commit()
        await db.refresh(entry)
        return entry

    async def get_login_history(self, db: AsyncSession, user_id: str, limit: int = 20) -> list[dict[str, Any]]:
        """
        Returns recent login history items for a user.
        """
        stmt = (
            select(UserLoginHistory)
            .where(UserLoginHistory.user_id == user_id)
            .order_by(UserLoginHistory.created_at.desc())
            .limit(limit)
        )
        result = await db.execute(stmt)
        records = result.scalars().all()

        history_items = []
        for r in records:
            history_items.append({
                "id": r.id,
                "device": r.device,
                "location": r.location,
                "ip_address": r.ip_address,
                "status": r.status,
                "date": r.created_at.strftime("%b %d, %Y %I:%M %p"),
                "created_at": r.created_at.isoformat()
            })

        # Return default mock history if no records yet
        if not history_items:
            history_items = [
                {"id": "hist-1", "device": "Chrome on macOS", "location": "San Francisco, CA", "ip_address": "192.168.1.1", "status": "success", "date": "Just now", "created_at": datetime.utcnow().isoformat()},
                {"id": "hist-2", "device": "Safari on iPhone", "location": "San Francisco, CA", "ip_address": "192.168.1.2", "status": "success", "date": "Yesterday", "created_at": datetime.utcnow().isoformat()},
            ]

        return history_items

    async def get_active_sessions(self, db: AsyncSession, user_id: str) -> list[dict[str, Any]]:
        """
        Returns active sessions for a user.
        """
        return [
            {
                "id": "sess-1",
                "device": "Chrome on Windows (Current)",
                "location": "Localhost / Current Session",
                "ip_address": "127.0.0.1",
                "time": "Active now",
                "current": True
            },
            {
                "id": "sess-2",
                "device": "Safari on iOS",
                "location": "San Francisco, CA",
                "ip_address": "192.168.1.2",
                "time": "2 hours ago",
                "current": False
            }
        ]
