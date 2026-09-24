"""
Company Repository

Handles all database interactions for the Company entity using Async SQLAlchemy 2.x.
Includes support for pagination, searching, filtering, and soft deletes.
"""

from datetime import datetime, timezone
import math

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.company import Company


class CompanyRepository:
    """
    Data access layer for Company operations.
    """

    async def get_by_id(
        self,
        db: AsyncSession,
        company_id: str,
        include_deleted: bool = False
    ) -> Company | None:
        """
        Retrieves a company by its UUID primary key.
        """
        query = select(Company).where(Company.id == company_id)
        if not include_deleted:
            query = query.where(Company.deleted_at.is_(None))
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def get_by_name(
        self,
        db: AsyncSession,
        name: str,
        include_deleted: bool = False
    ) -> Company | None:
        """
        Retrieves a company by exact name match.
        """
        query = select(Company).where(func.lower(Company.name) == func.lower(name.strip()))
        if not include_deleted:
            query = query.where(Company.deleted_at.is_(None))
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def create(
        self,
        db: AsyncSession,
        company_data: dict
    ) -> Company:
        """
        Persists a new Company record into MySQL.
        """
        company = Company(**company_data)
        db.add(company)
        await db.commit()
        await db.refresh(company)
        return company

    async def update(
        self,
        db: AsyncSession,
        company: Company,
        update_data: dict
    ) -> Company:
        """
        Updates fields of an existing Company instance.
        """
        for key, value in update_data.items():
            if hasattr(company, key):
                setattr(company, key, value)
        
        company.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.commit()
        await db.refresh(company)
        return company

    async def soft_delete(
        self,
        db: AsyncSession,
        company: Company,
        deleted_by_id: str
    ) -> Company:
        """
        Performs a soft delete by updating deleted_at timestamp and deleted_by user ID.
        """
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        company.deleted_at = now
        company.deleted_by = deleted_by_id
        company.status = "archived"
        await db.commit()
        await db.refresh(company)
        return company

    async def list_and_search(
        self,
        db: AsyncSession,
        page: int = 1,
        size: int = 10,
        search: str | None = None,
        sort: str = "created_at",
        order: str = "desc",
        industry: str | None = None,
        location: str | None = None,
        company_size: str | None = None
    ) -> tuple[list[Company], int]:
        """
        Lists companies with support for pagination, searching, filtering, and dynamic sorting.
        Excludes soft-deleted records.
        
        Returns:
            Tuple of (list_of_companies, total_matching_count).
        """
        # Base query excluding soft deleted companies
        query = select(Company).where(Company.deleted_at.is_(None))
        count_query = select(func.count(Company.id)).where(Company.deleted_at.is_(None))

        # Apply search filter across name, description, industry, location
        if search and search.strip():
            search_pattern = f"%{search.strip()}%"
            search_clause = or_(
                Company.name.ilike(search_pattern),
                Company.description.ilike(search_pattern),
                Company.industry.ilike(search_pattern),
                Company.location.ilike(search_pattern)
            )
            query = query.where(search_clause)
            count_query = count_query.where(search_clause)

        # Apply specific field filters
        if industry and industry.strip():
            query = query.where(func.lower(Company.industry) == func.lower(industry.strip()))
            count_query = count_query.where(func.lower(Company.industry) == func.lower(industry.strip()))

        if location and location.strip():
            query = query.where(func.lower(Company.location) == func.lower(location.strip()))
            count_query = count_query.where(func.lower(Company.location) == func.lower(location.strip()))

        if company_size and company_size.strip():
            query = query.where(Company.company_size == company_size.strip())
            count_query = count_query.where(Company.company_size == company_size.strip())

        # Execute total count query
        total_result = await db.execute(count_query)
        total_count = total_result.scalar_one() or 0

        # Apply sorting
        sort_column = getattr(Company, sort, Company.created_at)
        if order.lower() == "asc":
            query = query.order_by(sort_column.asc())
        else:
            query = query.order_by(sort_column.desc())

        # Apply pagination (offset & limit)
        offset = (page - 1) * size
        query = query.offset(offset).limit(size)

        # Execute list query
        result = await db.execute(query)
        companies = list(result.scalars().all())

        return companies, total_count
