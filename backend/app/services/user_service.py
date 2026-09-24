"""
User Service

Contains business logic related to users.
"""

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.user import UserCreate, UserUpdate


class UserService:

    def __init__(self):
        self.user_repository = UserRepository()

    async def create_user(
        self,
        db: AsyncSession,
        user_data: UserCreate
    ) -> User:

        # Check existing email
        existing_user = await self.user_repository.get_by_email(
            db,
            user_data.email
        )

        if existing_user:
            raise ValueError(
                "Email already registered"
            )

        # Hash password using central security module
        if len(user_data.password.encode("utf-8")) > 72:
            raise ValueError(
                "Password is too long. Maximum 72 characters allowed."
            )
        
        hashed_pwd = hash_password(user_data.password)

        # Prepare database data
        user_dict = {
            "email": user_data.email,
            "hashed_password": hashed_pwd,
            "first_name": user_data.first_name,
            "last_name": user_data.last_name,
            "role": user_data.role.value if hasattr(user_data.role, "value") else str(user_data.role),
        }

        # Save using repository
        user = await self.user_repository.create(
            db,
            user_dict
        )

        return user

    async def get_user_by_email(
        self,
        db: AsyncSession,
        email: str
    ) -> User | None:
        return await self.user_repository.get_by_email(
            db,
            email
        )

    async def get_user_by_id(
        self,
        db: AsyncSession,
        user_id: str
    ) -> User | None:
        return await self.user_repository.get_by_id(
            db,
            user_id
        )

    async def update_user(
        self,
        db: AsyncSession,
        user_id: str,
        user_data: UserUpdate
    ) -> User | None:
        """
        Updates the user's details (e.g., first_name, last_name).
        """
        user = await self.get_user_by_id(db, user_id)
        if not user:
            return None
        
        update_dict = user_data.model_dump(exclude_unset=True)
        return await self.user_repository.update(db, user, update_dict)

    async def list_users(
        self,
        db: AsyncSession,
        page: int = 1,
        size: int = 10,
        search: str | None = None,
        role: str | None = None,
        status: str | None = None,
        sort: str = "created_at",
        order: str = "desc",
    ) -> tuple[list[User], int]:
        return await self.user_repository.list_and_search(
            db, page, size, search, role, status, sort, order
        )

    async def update_user_status(
        self,
        db: AsyncSession,
        user_id: str,
        is_active: bool
    ) -> User | None:
        user = await self.get_user_by_id(db, user_id)
        if not user:
            return None
        return await self.user_repository.update(db, user, {"is_active": is_active})