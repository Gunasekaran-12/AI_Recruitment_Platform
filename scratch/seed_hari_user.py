import asyncio
import sys
import os

sys.path.insert(0, os.path.abspath("backend"))

from app.database.session import AsyncSessionLocal
from app.models.user import User, UserRole
from app.core.security import hash_password
from sqlalchemy import select

async def seed_user():
    email = "hari@gmail.com"
    password = "password123"
    
    async with AsyncSessionLocal() as db:
        query = select(User).where(User.email == email)
        result = await db.execute(query)
        user = result.scalar_one_or_none()
        
        if user:
            print(f"User {email} found in database. Resetting password and ensuring active status...")
            user.hashed_password = hash_password(password)
            user.is_active = True
            user.is_verified = True
            await db.commit()
            print(f"User {email} updated successfully!")
        else:
            print(f"User {email} not found. Creating user account...")
            new_user = User(
                email=email,
                hashed_password=hash_password(password),
                first_name="Hari",
                last_name="User",
                role=UserRole.CANDIDATE.value,
                is_active=True,
                is_verified=True
            )
            db.add(new_user)
            await db.commit()
            print(f"User {email} created successfully!")

if __name__ == "__main__":
    asyncio.run(seed_user())
