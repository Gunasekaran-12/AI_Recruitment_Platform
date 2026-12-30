"""
User Settings Database Model

Represents user_settings table in MySQL storing notifications, appearance,
language/region, privacy preferences, connected accounts, and recovery options.
"""

from datetime import datetime
import uuid

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    JSON,
    String,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class UserSettings(Base):
    __tablename__ = "user_settings"

    # Primary Key
    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
        index=True
    )

    # Foreign key to User
    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True
    )

    # JSON preferences
    notifications: Mapped[dict | None] = mapped_column(
        JSON,
        nullable=True,
        default=lambda: {
            "push": True,
            "email": True,
            "interview": True,
            "application": True,
            "recruiter": True,
            "weeklyReport": False,
            "jobRec": True,
            "marketing": False,
        }
    )

    appearance: Mapped[dict | None] = mapped_column(
        JSON,
        nullable=True,
        default=lambda: {
            "theme": "system",
            "accentColor": "#7c3aed",
            "compactMode": False,
            "fontSize": "md",
        }
    )

    language_region: Mapped[dict | None] = mapped_column(
        JSON,
        nullable=True,
        default=lambda: {
            "language": "en",
            "country": "US",
            "timezone": "America/Los_Angeles",
            "currency": "USD",
            "dateFormat": "MM/DD/YYYY",
            "timeFormat": "12h",
        }
    )

    privacy: Mapped[dict | None] = mapped_column(
        JSON,
        nullable=True,
        default=lambda: {
            "publicProfile": True,
            "resumeVisibility": "recruiters",
            "contactVisibility": "recruiters",
            "recruiterVisibility": True,
            "searchEngineVisibility": False,
        }
    )

    connected_accounts: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True,
        default=lambda: [
            {"id": "google", "label": "Google", "abbr": "G", "color": "bg-red-500", "email": None, "connected": False},
            {"id": "linkedin", "label": "LinkedIn", "abbr": "in", "color": "bg-blue-600", "email": None, "connected": False},
            {"id": "github", "label": "GitHub", "abbr": "GH", "color": "bg-slate-800", "email": None, "connected": False},
            {"id": "microsoft", "label": "Microsoft", "abbr": "MS", "color": "bg-blue-500", "email": None, "connected": False},
        ]
    )

    # Security & Recovery
    recovery_email: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True
    )

    recovery_phone: Mapped[str | None] = mapped_column(
        String(50),
        nullable=True
    )

    two_factor_enabled: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
    )

    onboarding_state: Mapped[dict | None] = mapped_column(
        JSON,
        nullable=True,
        default=lambda: {
            "prompted": False,
            "choice": None,
            "skipped": False,
            "completed": False,
            "current_step": 0,
            "completed_steps": [],
        }
    )

    # Timestamps
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False
    )

    # Relationship
    user = relationship(
        "User",
        foreign_keys=[user_id],
        lazy="selectin"
    )
