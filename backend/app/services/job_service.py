"""
Job Service

Business logic layer for Job management, handling lifecycle status transitions (publish, close, reopen),
RBAC authorization checks, company verification, view tracking, and status-based visibility.
"""

import math

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User, UserRole
from app.repositories.company_repository import CompanyRepository
from app.repositories.job_repository import JobRepository
from app.schemas.job import (
    JobCreate,
    JobResponse,
    JobStatus,
    JobUpdate,
    PaginatedJobResponse,
)


class JobService:
    """
    Service layer orchestrating Job logic and permissions.
    """

    def __init__(
        self,
        job_repo: JobRepository | None = None,
        company_repo: CompanyRepository | None = None
    ):
        self.job_repo = job_repo or JobRepository()
        self.company_repo = company_repo or CompanyRepository()

    async def create_job(
        self,
        db: AsyncSession,
        job_data: JobCreate,
        current_user: User
    ) -> JobResponse:
        """
        Creates a new job posting.
        Only Recruiters and Admins can post jobs.
        """
        user_role_str = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
        if user_role_str not in [UserRole.ADMIN.value, UserRole.RECRUITER.value]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only Recruiters and Admins are authorized to post jobs."
            )

        # Verify that the referenced Company exists
        company = await self.company_repo.get_by_id(db, company_id=job_data.company_id)
        if not company:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Company with ID '{job_data.company_id}' does not exist."
            )

        if user_role_str == UserRole.RECRUITER.value and company.created_by and str(company.created_by) != str(current_user.id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only post jobs under a company you own."
            )

        payload = job_data.model_dump()
        # Convert enum types to plain string values if needed
        for key in ["employment_type", "experience_level", "work_mode"]:
            if key in payload and hasattr(payload[key], "value"):
                payload[key] = payload[key].value

        payload["recruiter_id"] = current_user.id
        payload["status"] = job_data.status.value if getattr(job_data, "status", None) else JobStatus.PUBLISHED.value
        payload["views_count"] = 0
        payload["applications_count"] = 0

        job = await self.job_repo.create(db, payload)
        return JobResponse.model_validate(job)

    async def get_job_by_id(
        self,
        db: AsyncSession,
        job_id: str,
        current_user: User | None = None
    ) -> JobResponse:
        """
        Retrieves job details and increments view count.
        Candidates can only view published jobs.
        """
        job = await self.job_repo.get_by_id(db, job_id=job_id)
        if not job:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job position not found."
            )

        # Status visibility check
        if job.status != JobStatus.PUBLISHED.value:
            if not current_user:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="This job posting is not currently published."
                )
            user_role_str = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
            if user_role_str != UserRole.ADMIN.value and job.recruiter_id != current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="This job posting is not published yet."
                )

        # Increment view count
        await self.job_repo.increment_views(db, job)
        return JobResponse.model_validate(job)

    async def update_job(
        self,
        db: AsyncSession,
        job_id: str,
        update_data: JobUpdate,
        current_user: User
    ) -> JobResponse:
        """
        Updates job details.
        Admin can update any job; Recruiter can only update jobs they posted.
        """
        job = await self.job_repo.get_by_id(db, job_id=job_id)
        if not job:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job position not found."
            )

        user_role_str = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
        if user_role_str not in [UserRole.ADMIN.value, UserRole.RECRUITER.value] and job.recruiter_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to edit this job posting."
            )

        payload = update_data.model_dump(exclude_unset=True)
        for key in ["employment_type", "experience_level", "work_mode", "status"]:
            if key in payload and payload[key] is not None and hasattr(payload[key], "value"):
                payload[key] = payload[key].value

        updated_job = await self.job_repo.update(db, job, payload)
        return JobResponse.model_validate(updated_job)

    async def soft_delete_job(
        self,
        db: AsyncSession,
        job_id: str,
        current_user: User
    ) -> dict[str, str]:
        """
        Soft deletes a job posting.
        """
        job = await self.job_repo.get_by_id(db, job_id=job_id)
        if not job:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job position not found."
            )

        user_role_str = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
        if user_role_str not in [UserRole.ADMIN.value, UserRole.RECRUITER.value] and job.recruiter_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to delete this job posting."
            )

        await self.job_repo.soft_delete(db, job)

        # Notify candidates who applied for this job
        try:
            from app.repositories.job_application_repository import JobApplicationRepository
            from app.services.notification_service import NotificationService
            
            app_repo = JobApplicationRepository()
            notification_svc = NotificationService()
            
            apps, _ = await app_repo.list_and_search(db, job_id=job_id, size=500)
            candidate_ids = [app.candidate_id for app in apps if app.candidate_id]
            
            if candidate_ids:
                await notification_svc.notify_users_batch(
                    db=db,
                    user_ids=candidate_ids,
                    title="Job Position Removed",
                    message=f"The job '{job.title}' that you applied for has been removed by the employer.",
                    notification_type="JOB_DELETED",
                    link="/candidate/applications"
                )
        except Exception as e:
            logger.warning(f"Failed to dispatch job deletion notifications: {e}")

        return {
            "status": "success",
            "message": f"Job posting '{job.title}' successfully deleted."
        }

    async def publish_job(
        self,
        db: AsyncSession,
        job_id: str,
        current_user: User
    ) -> JobResponse:
        """
        Publishes a draft or ended/closed job posting.
        If the deadline has passed, automatically extends the deadline 30 days into the future.
        """
        job = await self.job_repo.get_by_id(db, job_id=job_id)
        if not job:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job position not found."
            )

        payload: dict = {"status": JobStatus.PUBLISHED.value}
        if job.application_deadline and job.application_deadline.replace(tzinfo=None) < datetime.utcnow():
            from datetime import timedelta
            payload["application_deadline"] = datetime.utcnow() + timedelta(days=30)

        updated_job = await self.job_repo.update(db, job, payload)
        return JobResponse.model_validate(updated_job)

    async def close_job(
        self,
        db: AsyncSession,
        job_id: str,
        current_user: User
    ) -> JobResponse:
        """
        Closes an active job posting.
        """
        return await self.update_job(
            db=db,
            job_id=job_id,
            update_data=JobUpdate(status=JobStatus.CLOSED),
            current_user=current_user
        )

    async def reopen_job(
        self,
        db: AsyncSession,
        job_id: str,
        current_user: User
    ) -> JobResponse:
        """
        Reopens a closed/ended job posting back to published status and extends expired deadline.
        """
        job = await self.job_repo.get_by_id(db, job_id=job_id)
        if not job:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job position not found."
            )

        payload: dict = {"status": JobStatus.PUBLISHED.value}
        if job.application_deadline and job.application_deadline.replace(tzinfo=None) < datetime.utcnow():
            from datetime import timedelta
            payload["application_deadline"] = datetime.utcnow() + timedelta(days=30)

        updated_job = await self.job_repo.update(db, job, payload)
        return JobResponse.model_validate(updated_job)

    async def search_and_list_jobs(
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
        status_filter: str | None = None,
        is_featured: bool | None = None,
        sort: str = "created_at",
        order: str = "desc",
        current_user: User | None = None
    ) -> PaginatedJobResponse:
        """
        Lists and searches jobs with role-sensitive status rules.
        """
        size = min(max(1, size), 100)
        page = max(1, page)

        # Candidates / Unauthenticated users can strictly only see published jobs
        effective_status = status_filter
        if not current_user:
            effective_status = JobStatus.PUBLISHED.value
        else:
            user_role_str = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
            if user_role_str == UserRole.CANDIDATE.value:
                effective_status = JobStatus.PUBLISHED.value

        jobs, total = await self.job_repo.list_and_search(
            db=db,
            page=page,
            size=size,
            keyword=keyword,
            location=location,
            company_id=company_id,
            recruiter_id=recruiter_id,
            work_mode=work_mode,
            employment_type=employment_type,
            experience_level=experience_level,
            salary_min=salary_min,
            salary_max=salary_max,
            status=effective_status,
            is_featured=is_featured,
            sort=sort,
            order=order
        )

        pages = math.ceil(total / size) if total > 0 else 0
        items = [JobResponse.model_validate(j) for j in jobs]

        return PaginatedJobResponse(
            items=items,
            total=total,
            page=page,
            size=size,
            pages=pages
        )
