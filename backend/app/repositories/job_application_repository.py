"""
Job Application Repository

Handles database operations for the JobApplication entity using Async SQLAlchemy 2.x.
Provides pagination, filtering by candidate, recruiter, company, job, status, date ranges, and sorting.
"""

from datetime import datetime, timezone

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.job_application import JobApplication
from app.models.job import Job


class JobApplicationRepository:
    """
    Data access layer for JobApplication database operations.
    """

    async def get_by_id(
        self,
        db: AsyncSession,
        application_id: str,
        include_deleted: bool = False
    ) -> JobApplication | None:
        """
        Retrieves a job application by its UUID primary key.
        """
        query = select(JobApplication).where(JobApplication.id == application_id)
        if not include_deleted:
            query = query.where(JobApplication.deleted_at.is_(None))
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def get_by_job_and_candidate(
        self,
        db: AsyncSession,
        job_id: str,
        candidate_id: str,
        include_deleted: bool = False
    ) -> JobApplication | None:
        """
        Retrieves a job application for a specific candidate and job.
        Used to prevent duplicate active applications.
        """
        query = select(JobApplication).where(
            JobApplication.job_id == job_id,
            JobApplication.candidate_id == candidate_id
        )
        if not include_deleted:
            query = query.where(JobApplication.deleted_at.is_(None))
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def create(
        self,
        db: AsyncSession,
        application_data: dict
    ) -> JobApplication:
        """
        Persists a new JobApplication record.
        """
        application = JobApplication(**application_data)
        db.add(application)
        await db.commit()
        await db.refresh(application)
        return application

    async def update(
        self,
        db: AsyncSession,
        application: JobApplication,
        update_data: dict
    ) -> JobApplication:
        """
        Updates an existing JobApplication instance.
        """
        for key, value in update_data.items():
            if hasattr(application, key):
                setattr(application, key, value)

        application.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.commit()
        await db.refresh(application)
        return application

    async def soft_delete(
        self,
        db: AsyncSession,
        application: JobApplication
    ) -> JobApplication:
        """
        Performs a soft delete by setting the deleted_at timestamp.
        """
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        application.deleted_at = now
        await db.commit()
        await db.refresh(application)
        return application

    async def list_and_search(
        self,
        db: AsyncSession,
        page: int = 1,
        size: int = 10,
        candidate_id: str | None = None,
        recruiter_id: str | None = None,
        job_id: str | None = None,
        company_id: str | None = None,
        status: str | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
        sort: str = "newest",
        order: str = "desc"
    ) -> tuple[list[JobApplication], int]:
        """
        Lists job applications with filtering, sorting, and pagination.
        Excludes soft-deleted records.
        """
        query = select(JobApplication).where(JobApplication.deleted_at.is_(None))
        count_query = select(func.count(JobApplication.id)).where(JobApplication.deleted_at.is_(None))

        # Join with Job to filter by company or recruiter
        if company_id:
            query = query.join(Job, JobApplication.job_id == Job.id).where(Job.company_id == company_id)
            count_query = count_query.join(Job, JobApplication.job_id == Job.id).where(Job.company_id == company_id)

        # Filters
        if candidate_id:
            query = query.where(JobApplication.candidate_id == candidate_id)
            count_query = count_query.where(JobApplication.candidate_id == candidate_id)

        if recruiter_id:
            if not company_id:
                query = query.join(Job, JobApplication.job_id == Job.id, isouter=True)
                count_query = count_query.join(Job, JobApplication.job_id == Job.id, isouter=True)
            query = query.where(or_(JobApplication.recruiter_id == recruiter_id, Job.recruiter_id == recruiter_id))
            count_query = count_query.where(or_(JobApplication.recruiter_id == recruiter_id, Job.recruiter_id == recruiter_id))

        if job_id:
            query = query.where(JobApplication.job_id == job_id)
            count_query = count_query.where(JobApplication.job_id == job_id)

        if status:
            query = query.where(JobApplication.status == status)
            count_query = count_query.where(JobApplication.status == status)

        if start_date:
            query = query.where(JobApplication.applied_at >= start_date)
            count_query = count_query.where(JobApplication.applied_at >= start_date)

        if end_date:
            query = query.where(JobApplication.applied_at <= end_date)
            count_query = count_query.where(JobApplication.applied_at <= end_date)

        # Total matching records count
        total_result = await db.execute(count_query)
        total_count = total_result.scalar_one() or 0

        # Sorting
        if sort == "status":
            sort_column = JobApplication.status
        elif sort == "interview_date":
            sort_column = JobApplication.interview_date
        elif sort == "oldest":
            sort_column = JobApplication.applied_at
            order = "asc"  # Oldest is always asc applied_at
        else:  # newest
            sort_column = JobApplication.applied_at
            order = "desc"  # Newest is always desc applied_at

        if order.lower() == "asc":
            query = query.order_by(sort_column.asc())
        else:
            query = query.order_by(sort_column.desc())

        # Pagination
        offset = (page - 1) * size
        query = query.offset(offset).limit(size)

        result = await db.execute(query)
        applications = list(result.scalars().all())

        return applications, total_count
