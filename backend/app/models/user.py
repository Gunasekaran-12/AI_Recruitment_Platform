"""
User Database Model

Represents users table in MySQL.
"""

from datetime import datetime
from enum import Enum
import uuid

from sqlalchemy import String, Boolean, DateTime
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


# User roles
class UserRole(str, Enum):
    ADMIN = "admin"
    RECRUITER = "recruiter"
    HR_MANAGER = "hr_manager"
    HIRING_MANAGER = "hiring_manager"
    CANDIDATE = "candidate"



class User(Base):

    __tablename__ = "users"


    # Primary Key
    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4())
    )


    # Login Information
    email: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        index=True,
        nullable=False
    )


    hashed_password: Mapped[str] = mapped_column(
        String(255),
        nullable=False
    )


    # Profile Information
    first_name: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )


    last_name: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )


    # Role
    role: Mapped[str] = mapped_column(
        String(20),
        default=UserRole.CANDIDATE.value
    )


    # Status
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True
    )


    is_verified: Mapped[bool] = mapped_column(
        Boolean,
        default=False
    )


    # Time tracking
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow
    )


    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow
    )