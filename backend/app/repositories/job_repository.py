"""
Job Repository

Handles database operations for the Job entity using Async SQLAlchemy 2.x.
Provides advanced filtering, keyword searching across multiple fields, and view counter increments.
"""

from datetime import datetime, timezone

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.job import Job


class JobRepository:
    """
    Data access layer for Job management.
    """

    async def get_by_id(
        self,
        db: AsyncSession,
        job_id: str,
        include_deleted: bool = False
    ) -> Job | None:
        """
        Retrieves a job by its UUID primary key.
        """
        query = select(Job).where(Job.id == job_id)
        if not include_deleted:
            query = query.where(Job.deleted_at.is_(None))
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def create(
        self,
        db: AsyncSession,
        job_data: dict
    ) -> Job:
        """
        Persists a new Job record.
        """
        job = Job(**job_data)
        db.add(job)
        await db.commit()
        await db.refresh(job)
        return job

    async def update(
        self,
        db: AsyncSession,
        job: Job,
        update_data: dict
    ) -> Job:
        """
        Updates an existing Job instance.
        """
        for key, value in update_data.items():
            if hasattr(job, key):
                setattr(job, key, value)

        job.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.commit()
        await db.refresh(job)
        return job

    async def soft_delete(
        self,
        db: AsyncSession,
        job: Job
    ) -> Job:
        """
        Performs soft deletion by marking deleted_at timestamp.
        """
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        job.deleted_at = now
        job.status = "closed"
        await db.commit()
        await db.refresh(job)
        return job

    async def increment_views(
        self,
        db: AsyncSession,
        job: Job
    ) -> None:
        """
        Increments the views counter for a job.
        """
        job.views_count += 1
        await db.commit()

    async def list_and_search(
        self,
        db: AsyncSession,
        page: int = 1,
        size: int = 10,
        keyword: str | None = None,
        location: str | None = None,
        company_id: str | None = None,
        recruiter_id: str | None = None,
        work_mode: str | None = None,
        employment_type: str | None = None,
        experience_level: str | None = None,
        salary_min: int | None = None,
        salary_max: int | None = None,
        status: str | None = None,
        is_featured: bool | None = None,
        sort: str = "created_at",
        order: str = "desc"
    ) -> tuple[list[Job], int]:
        """
        Lists jobs with advanced multi-field search, filtering, and pagination.
        Excludes soft-deleted records.
        """
        query = select(Job).where(Job.deleted_at.is_(None))
        count_query = select(func.count(Job.id)).where(Job.deleted_at.is_(None))

        # Keyword search across title, description, skills, location
        if keyword and keyword.strip():
            kw_pattern = f"%{keyword.strip()}%"
            search_clause = or_(
                Job.title.ilike(kw_pattern),
                Job.description.ilike(kw_pattern),
                Job.requirements.ilike(kw_pattern),
                Job.location.ilike(kw_pattern)
            )
            query = query.where(search_clause)
            count_query = count_query.where(search_clause)

        # Filters
        if location and location.strip():
            query = query.where(Job.location.ilike(f"%{location.strip()}%"))
            count_query = count_query.where(Job.location.ilike(f"%{location.strip()}%"))

        if company_id:
            query = query.where(Job.company_id == company_id)
            count_query = count_query.where(Job.company_id == company_id)

        if recruiter_id:
            query = query.where(Job.recruiter_id == recruiter_id)
            count_query = count_query.where(Job.recruiter_id == recruiter_id)

        if work_mode:
            query = query.where(Job.work_mode == work_mode)
            count_query = count_query.where(Job.work_mode == work_mode)

        if employment_type:
            query = query.where(Job.employment_type == employment_type)
            count_query = count_query.where(Job.employment_type == employment_type)

        if experience_level:
            query = query.where(Job.experience_level == experience_level)
            count_query = count_query.where(Job.experience_level == experience_level)

        if status:
            if status.lower() == "published":
                query = query.where(func.lower(Job.status).in_(["published", "active", "draft"]))
                count_query = count_query.where(func.lower(Job.status).in_(["published", "active", "draft"]))
            else:
                query = query.where(func.lower(Job.status) == status.lower())
                count_query = count_query.where(func.lower(Job.status) == status.lower())

        if is_featured is not None:
            query = query.where(Job.is_featured == is_featured)
            count_query = count_query.where(Job.is_featured == is_featured)

        if salary_min is not None:
            query = query.where(or_(Job.salary_max >= salary_min, Job.salary_min >= salary_min))
            count_query = count_query.where(or_(Job.salary_max >= salary_min, Job.salary_min >= salary_min))

        if salary_max is not None:
            query = query.where(or_(Job.salary_min <= salary_max, Job.salary_max <= salary_max))
            count_query = count_query.where(or_(Job.salary_min <= salary_max, Job.salary_max <= salary_max))

        # Total matching records count
        total_result = await db.execute(count_query)
        total_count = total_result.scalar_one() or 0

        # Sorting
        sort_column = getattr(Job, sort, Job.created_at)
        if order.lower() == "asc":
            query = query.order_by(sort_column.asc())
        else:
            query = query.order_by(sort_column.desc())

        # Pagination
        offset = (page - 1) * size
        query = query.offset(offset).limit(size)

        result = await db.execute(query)
        jobs = list(result.scalars().all())

        return jobs, total_count
