"""
User Repository

Handles all database operations related to User.
"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.schemas.user import UserCreate


class UserRepository:


    async def get_by_email(
        self,
        db: AsyncSession,
        email: str
    ) -> User | None:

        result = await db.execute(
            select(User)
            .where(User.email == email)
        )

        return result.scalar_one_or_none()



    async def get_by_id(
        self,
        db: AsyncSession,
        user_id: str
    ) -> User | None:

        result = await db.execute(
            select(User)
            .where(User.id == user_id)
        )

        return result.scalar_one_or_none()



    async def create(
        self,
        db: AsyncSession,
        user_data: dict
    ) -> User:


        user = User(
            **user_data
        )


        db.add(user)

        await db.commit()

        await db.refresh(user)


        return user



    async def update(
        self,
        db: AsyncSession,
        user: User,
        update_data: dict
    ) -> User:


        for key, value in update_data.items():

            setattr(
                user,
                key,
                value
            )


        await db.commit()

        await db.refresh(user)


        return user



    async def delete(
        self,
        db: AsyncSession,
        user: User
    ):

        await db.delete(user)

        await db.commit()

    async def list_and_search(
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
        from sqlalchemy import func, or_
        query = select(User)
        count_query = select(func.count(User.id))

        filters = []
        if search:
            pattern = f"%{search.strip()}%"
            filters.append(
                or_(
                    User.first_name.ilike(pattern),
                    User.last_name.ilike(pattern),
                    User.email.ilike(pattern),
                )
            )
        if role:
            filters.append(User.role == role.lower())
        if status:
            if status.lower() in ["active", "true", "1"]:
                filters.append(User.is_active.is_(True))
            elif status.lower() in ["suspended", "inactive", "false", "0"]:
                filters.append(User.is_active.is_(False))

        if filters:
            for f in filters:
                query = query.where(f)
                count_query = count_query.where(f)

        total_res = await db.execute(count_query)
        total = total_res.scalar_one() or 0

        sort_attr = getattr(User, sort, User.created_at)
        if order.lower() == "desc":
            query = query.order_by(sort_attr.desc())
        else:
            query = query.order_by(sort_attr.asc())

        offset = (page - 1) * size
        query = query.offset(offset).limit(size)

        res = await db.execute(query)
        users = list(res.scalars().all())

        return users, total