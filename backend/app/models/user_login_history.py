"""
User Login History Database Model

Tracks user login attempts, devices, IP addresses, and status.
"""

from datetime import datetime
import uuid

from sqlalchemy import (
    DateTime,
    ForeignKey,
    String,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class UserLoginHistory(Base):
    __tablename__ = "user_login_history"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
        index=True
    )

    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    device: Mapped[str] = mapped_column(
        String(255),
        default="Unknown Device",
        nullable=False
    )

    ip_address: Mapped[str] = mapped_column(
        String(45),
        default="127.0.0.1",
        nullable=False
    )

    location: Mapped[str] = mapped_column(
        String(255),
        default="Localhost",
        nullable=False
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default="success",
        nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False
    )

    user = relationship(
        "User",
        foreign_keys=[user_id],
        lazy="selectin"
    )
