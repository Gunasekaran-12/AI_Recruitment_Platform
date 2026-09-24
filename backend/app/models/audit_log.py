"""
AuditLog Database Model

Represents audit_logs table in MySQL.
"""

from datetime import datetime
import uuid

from sqlalchemy import String, Text, DateTime, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
        index=True
    )

    user_id: Mapped[str | None] = mapped_column(
        String(36),
        nullable=True,
        index=True
    )

    user_email: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
        index=True
    )

    action: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
        index=True
    )

    resource: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        index=True
    )

    details: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )

    ip_address: Mapped[str | None] = mapped_column(
        String(45),
        nullable=True
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default="SUCCESS",
        nullable=False,
        index=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
        index=True
    )
