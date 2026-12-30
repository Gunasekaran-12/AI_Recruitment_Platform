"""
User Settings & Session Management Service
"""

import logging
from datetime import datetime, timezone
from typing import Any
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from app.models.user_settings import UserSettings
from app.models.user_login_history import UserLoginHistory
from app.schemas.settings import UserSettingsUpdate

logger = logging.getLogger(__name__)

MAX_TRACKED_SESSIONS = 10
MAX_ROTATED_JTIS = 30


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
        location: str = "Direct Connection",
        status: str = "success"
    ) -> UserLoginHistory:
        """
        Records a real login history entry for a user.
        """
        entry = UserLoginHistory(
            user_id=user_id,
            device=device[:255],
            ip_address=ip_address[:100],
            location=location[:255],
            status=status,
            created_at=datetime.utcnow()
        )
        db.add(entry)
        await db.commit()
        await db.refresh(entry)
        return entry

    async def register_auth_session(
        self,
        db: AsyncSession,
        user_id: str,
        jti: str,
        device: str = "Web Browser",
        ip_address: str = "127.0.0.1",
        location: str = "Direct Connection",
    ) -> str:
        """Stores an active refresh-token session JTI cleanly inside UserSettings."""
        settings_obj = await self.get_or_create_settings(db, user_id)
        state = dict(settings_obj.onboarding_state or {})
        sessions: list[dict[str, Any]] = list(state.get("__auth_sessions") or [])
        session_id = str(uuid.uuid4())
        now_iso = datetime.now(timezone.utc).isoformat()

        sessions.insert(0, {
            "session_id": session_id,
            "jti": jti,
            "device": device[:255],
            "ip_address": ip_address[:100],
            "location": location[:255],
            "created_at": now_iso,
            "last_used_at": now_iso,
            "revoked": False,
        })
        state["__auth_sessions"] = sessions[:MAX_TRACKED_SESSIONS]
        settings_obj.onboarding_state = state
        flag_modified(settings_obj, "onboarding_state")
        await db.commit()
        return session_id

    async def rotate_refresh_session(
        self,
        db: AsyncSession,
        user_id: str,
        old_jti: str,
        new_jti: str,
    ) -> str:
        """
        Validates refresh token rotation and detects token reuse attacks.
        Returns: "ok" | "reused" | "revoked"
        """
        settings_obj = await self.get_or_create_settings(db, user_id)
        state = dict(settings_obj.onboarding_state or {})
        sessions: list[dict[str, Any]] = list(state.get("__auth_sessions") or [])
        rotated_jtis: list[str] = list(state.get("__rotated_jtis") or [])

        # Reuse attack detection: previously rotated/revoked JTI replayed
        if old_jti in rotated_jtis:
            for s in sessions:
                if s.get("jti"):
                    rotated_jtis.append(s["jti"])
                s["revoked"] = True
            state["__auth_sessions"] = sessions
            state["__rotated_jtis"] = list(dict.fromkeys(rotated_jtis))[-MAX_ROTATED_JTIS:]
            settings_obj.onboarding_state = state
            flag_modified(settings_obj, "onboarding_state")
            await db.commit()
            return "reused"

        for s in sessions:
            if s.get("jti") == old_jti:
                if s.get("revoked"):
                    return "revoked"
                rotated_jtis.append(old_jti)
                s["jti"] = new_jti
                s["last_used_at"] = datetime.now(timezone.utc).isoformat()
                state["__auth_sessions"] = sessions
                state["__rotated_jtis"] = list(dict.fromkeys(rotated_jtis))[-MAX_ROTATED_JTIS:]
                settings_obj.onboarding_state = state
                flag_modified(settings_obj, "onboarding_state")
                await db.commit()
                return "ok"

        return "revoked"

    async def revoke_session(
        self,
        db: AsyncSession,
        user_id: str,
        *,
        session_id: str | None = None,
        jti: str | None = None,
        all_sessions: bool = False,
    ) -> int:
        """Revokes one or all refresh sessions for a user. Returns number revoked."""
        settings_obj = await self.get_or_create_settings(db, user_id)
        state = dict(settings_obj.onboarding_state or {})
        sessions: list[dict[str, Any]] = list(state.get("__auth_sessions") or [])
        rotated_jtis: list[str] = list(state.get("__rotated_jtis") or [])

        revoked_count = 0
        for s in sessions:
            match = (
                all_sessions
                or (session_id and s.get("session_id") == session_id)
                or (jti and s.get("jti") == jti)
            )
            if match and not s.get("revoked"):
                s["revoked"] = True
                if s.get("jti"):
                    rotated_jtis.append(s["jti"])
                revoked_count += 1

        state["__auth_sessions"] = sessions
        state["__rotated_jtis"] = list(dict.fromkeys(rotated_jtis))[-MAX_ROTATED_JTIS:]
        settings_obj.onboarding_state = state
        flag_modified(settings_obj, "onboarding_state")
        await db.commit()
        return revoked_count

    async def get_login_history(self, db: AsyncSession, user_id: str, limit: int = 20) -> list[dict[str, Any]]:
        """
        Returns real persisted login history items for a user (never hardcoded mocks).
        """
        stmt = (
            select(UserLoginHistory)
            .where(UserLoginHistory.user_id == user_id)
            .order_by(UserLoginHistory.created_at.desc())
            .limit(limit)
        )
        result = await db.execute(stmt)
        records = result.scalars().all()

        return [
            {
                "id": r.id,
                "device": r.device,
                "location": r.location,
                "ip_address": r.ip_address,
                "status": r.status,
                "date": r.created_at.strftime("%b %d, %Y %I:%M %p"),
                "created_at": r.created_at.isoformat(),
            }
            for r in records
        ]

    async def get_active_sessions(self, db: AsyncSession, user_id: str) -> list[dict[str, Any]]:
        """
        Returns real active (non-revoked) tracked sessions for a user.
        """
        settings_obj = await self.get_or_create_settings(db, user_id)
        state = settings_obj.onboarding_state or {}
        sessions: list[dict[str, Any]] = state.get("__auth_sessions") or []
        active = [s for s in sessions if not s.get("revoked")]
        return [
            {
                "id": s.get("session_id"),
                "device": s.get("device") or "Web Browser",
                "location": s.get("location") or "Direct Connection",
                "ip_address": s.get("ip_address") or "unknown",
                "time": s.get("last_used_at") or s.get("created_at"),
                "current": idx == 0,
            }
            for idx, s in enumerate(active)
        ]
