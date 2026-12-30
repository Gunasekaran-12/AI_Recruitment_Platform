"""
Database Seed Utility

Ensures default platform accounts (Admin, Candidate, Recruiter) exist on startup.
"""

import logging
from sqlalchemy import select
from app.database.session import AsyncSessionLocal
from app.models.user import User, UserRole
from app.core.security import hash_password

logger = logging.getLogger(__name__)

DEFAULT_USERS = [
    {
        "email": "hari@gmail.com",
        "password": "password123",
        "first_name": "Hari",
        "last_name": "Admin",
        "role": UserRole.ADMIN,
    },
    {
        "email": "admin@gmail.com",
        "password": "password123",
        "first_name": "Platform",
        "last_name": "Admin",
        "role": UserRole.ADMIN,
    },
    {
        "email": "karthick@gmail.com",
        "password": "password123",
        "first_name": "Karthick",
        "last_name": "Recruiter",
        "role": UserRole.RECRUITER,
    },
    {
        "email": "guna@gmail.com",
        "password": "password123",
        "first_name": "Guna",
        "last_name": "Candidate",
        "role": UserRole.CANDIDATE,
    },
    {
        "email": "hr@gmail.com",
        "password": "password123",
        "first_name": "Priya",
        "last_name": "HR Manager",
        "role": UserRole.HR_MANAGER,
    },
    {
        "email": "manager@gmail.com",
        "password": "password123",
        "first_name": "Vikram",
        "last_name": "Hiring Manager",
        "role": UserRole.HIRING_MANAGER,
    },
]


async def seed_default_users():
    """
    Ensures default admin (hari@gmail.com & admin@gmail.com), recruiter (karthick@gmail.com),
    and candidate (guna@gmail.com) exist with password 'password123' and active state.
    """
    try:
        async with AsyncSessionLocal() as db:
            for item in DEFAULT_USERS:
                res = await db.execute(select(User).where(User.email == item["email"]))
                existing = res.scalar_one_or_none()

                pwd_hash = hash_password(item["password"])

                if not existing:
                    user_obj = User(
                        email=item["email"],
                        hashed_password=pwd_hash,
                        first_name=item["first_name"],
                        last_name=item["last_name"],
                        role=item["role"],
                        is_active=True,
                        is_verified=True,
                    )
                    db.add(user_obj)
                    logger.info(f"Seeded user: {item['email']} ({item['role'].value})")
                else:
                    existing.hashed_password = pwd_hash
                    existing.role = item["role"]
                    existing.is_active = True
                    logger.info(f"Updated credentials & role for user: {item['email']}")

            await db.commit()
    except Exception as e:
        logger.warning(f"Default user seeding warning: {e}")
