"""
Job Application API Endpoints

REST API endpoints for applying, status transition state machine, details fetching,
notes updates, and soft deletes.
"""

from datetime import datetime

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies.auth import get_current_active_user, require_candidate, require_hiring_team, require_recruiter
from app.database.session import get_db
from app.models.user import User
from app.schemas.job_application import (
    JobApplicationCreate,
    JobApplicationResponse,
    JobApplicationStatusUpdate,
    JobApplicationUpdate,
    PaginatedJobApplicationResponse,
)
from app.services.job_application_service import JobApplicationService

router = APIRouter(prefix="/job-applications", tags=["Job Applications"])

application_service = JobApplicationService()


@router.post(
    "",
    response_model=JobApplicationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit Job Application",
    description="Allows a candidate to submit a job application with cover letter and resume."
)
@router.post(
    "/applications",
    response_model=JobApplicationResponse,
    status_code=status.HTTP_201_CREATED,
    include_in_schema=False
)
async def apply_for_job(
    application_data: JobApplicationCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_candidate)
) -> JobApplicationResponse:
    """
    Apply for Job.
    """
    return await application_service.apply_for_job(
        db=db,
        application_data=application_data,
        current_user=current_user
    )


@router.get(
    "/me",
    response_model=PaginatedJobApplicationResponse,
    status_code=status.HTTP_200_OK,
    summary="Get My Job Applications",
    description="Allows candidate to list and search their submitted applications."
)
@router.get(
    "/applications/me",
    response_model=PaginatedJobApplicationResponse,
    status_code=status.HTTP_200_OK,
    include_in_schema=False
)
async def get_my_applications(
    page: int = Query(default=1, ge=1),
    size: int = Query(default=10, ge=1, le=100),
    status_filter: str | None = Query(default=None, alias="status"),
    sort: str = Query(default="newest", pattern="^(newest|oldest|status|interview_date)$"),
    order: str = Query(default="desc", pattern="^(asc|desc)$"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_candidate)
) -> PaginatedJobApplicationResponse:
    """
    Get current user's job applications.
    """
    return await application_service.list_applications(
        db=db,
        page=page,
        size=size,
        candidate_id=current_user.id,
        status_filter=status_filter,
        sort=sort,
        order=order,
        current_user=current_user
    )


@router.get(
    "/job/{job_id}",
    response_model=PaginatedJobApplicationResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Job Applications List",
    description="Allows recruiter/admin to list all candidates' applications submitted for a job position."
)
@router.get(
    "/jobs/{job_id}/applications",
    response_model=PaginatedJobApplicationResponse,
    status_code=status.HTTP_200_OK,
    include_in_schema=False
)
async def get_job_applications(
    job_id: str,
    page: int = Query(default=1, ge=1),
    size: int = Query(default=10, ge=1, le=100),
    status_filter: str | None = Query(default=None, alias="status"),
    sort: str = Query(
        default="newest",
        pattern="^(newest|oldest|status|interview_date)$"
    ),
    order: str = Query(
        default="desc",
        pattern="^(asc|desc)$"
    ),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_hiring_team)
) -> PaginatedJobApplicationResponse:

    """
    Get job applications for a specific job.
    """
    return await application_service.list_applications(
        db=db,
        page=page,
        size=size,
        job_id=job_id,
        status_filter=status_filter,
        sort=sort,
        order=order,
        current_user=current_user
    )
    


@router.get(
    "",
    response_model=PaginatedJobApplicationResponse,
    status_code=status.HTTP_200_OK,
    summary="List Job Applications",
    description="Lists and filters job applications. Enforces role-based permissions."
)
@router.get(
    "/applications",
    response_model=PaginatedJobApplicationResponse,
    status_code=status.HTTP_200_OK,
    include_in_schema=False
)
async def list_applications(
    page: int = Query(default=1, ge=1),
    size: int = Query(default=10, ge=1, le=100),
    limit: int | None = Query(default=None, ge=1, le=100),
    offset: int | None = Query(default=None, ge=0),
    candidate: str | None = Query(default=None, description="Filter by candidate ID"),
    candidate_id: str | None = Query(default=None, description="Alias for candidate"),
    recruiter: str | None = Query(default=None, description="Filter by recruiter ID"),
    job: str | None = Query(default=None, description="Filter by job ID"),
    job_id: str | None = Query(default=None, description="Alias for job"),
    company: str | None = Query(default=None, description="Filter by company ID"),
    status: str | None = Query(default=None, description="Filter by status"),
    start_date: datetime | None = Query(default=None, description="Filter by start applied date"),
    end_date: datetime | None = Query(default=None, description="Filter by end applied date"),
    sort: str = Query(default="newest", pattern="^(newest|oldest|status|interview_date)$"),
    order: str = Query(default="desc", pattern="^(asc|desc)$"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> PaginatedJobApplicationResponse:
    """
    General list applications endpoint with search filters.
    """
    effective_size = limit if limit is not None else size
    effective_page = (offset // effective_size + 1) if offset is not None and effective_size > 0 else page
    effective_candidate = candidate or candidate_id
    effective_job = job or job_id

    return await application_service.list_applications(
        db=db,
        page=effective_page,
        size=effective_size,
        candidate_id=effective_candidate,
        recruiter_id=recruiter,
        job_id=effective_job,
        company_id=company,
        status_filter=status,
        start_date=start_date,
        end_date=end_date,
        sort=sort,
        order=order,
        current_user=current_user
    )


@router.get(
    "/{application_id}",
    response_model=JobApplicationResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Job Application Details",
    description="Retrieves details of a specific job application."
)
@router.get(
    "/applications/{application_id}",
    response_model=JobApplicationResponse,
    status_code=status.HTTP_200_OK,
    include_in_schema=False
)
async def get_application(
    application_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> JobApplicationResponse:
    """
    Get job application detail.
    """
    return await application_service.get_application_by_id(
        db=db,
        application_id=application_id,
        current_user=current_user
    )


@router.put(
    "/{application_id}",
    response_model=JobApplicationResponse,
    status_code=status.HTTP_200_OK,
    summary="Update Application Details",
    description="Allows recruiters to update application ratings, notes, and schedules."
)
@router.put(
    "/applications/{application_id}",
    response_model=JobApplicationResponse,
    status_code=status.HTTP_200_OK,
    include_in_schema=False
)
async def update_application(
    application_id: str,
    update_data: JobApplicationUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> JobApplicationResponse:
    """
    Update application details.
    """
    return await application_service.update_application(
        db=db,
        application_id=application_id,
        update_data=update_data,
        current_user=current_user
    )


@router.patch(
    "/{application_id}/status",
    response_model=JobApplicationResponse,
    status_code=status.HTTP_200_OK,
    summary="Update Application Status",
    description="Allows recruiter/admin to update status, or candidate to withdraw application."
)
@router.patch(
    "/applications/{application_id}/status",
    response_model=JobApplicationResponse,
    status_code=status.HTTP_200_OK,
    include_in_schema=False
)
async def update_application_status(
    application_id: str,
    status_data: JobApplicationStatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> JobApplicationResponse:
    """
    Update application status.
    """
    return await application_service.update_application_status(
        db=db,
        application_id=application_id,
        status_data=status_data,
        current_user=current_user
    )


@router.delete(
    "/{application_id}",
    status_code=status.HTTP_200_OK,
    summary="Soft Delete Application",
    description="Soft deletes/archives a job application."
)
@router.delete(
    "/applications/{application_id}",
    status_code=status.HTTP_200_OK,
    include_in_schema=False
)
async def delete_application(
    application_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> dict[str, str]:
    """
    Delete application endpoint.
    """
    return await application_service.soft_delete_application(
        db=db,
        application_id=application_id,
        current_user=current_user
    )


# ==========================================================
# Dedicated Hire / Reject Endpoints
# ==========================================================

class HireRejectPayload(BaseModel):
    recruiter_notes: str | None = None
    rejection_reason: str | None = None


@router.post(
    "/{application_id}/hire",
    response_model=JobApplicationResponse,
    status_code=status.HTTP_200_OK,
    summary="Hire Candidate",
    description="Transitions the application status to HIRED. Requires Recruiter or Admin role."
)
async def hire_candidate(
    application_id: str,
    payload: HireRejectPayload | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_hiring_team)
) -> JobApplicationResponse:
    """
    Mark a candidate as HIRED for this job application.
    """
    from app.schemas.job_application import ApplicationStatus as AppStatus
    status_data = JobApplicationStatusUpdate(
        status=AppStatus.HIRED,
        recruiter_notes=payload.recruiter_notes if payload else None,
    )
    return await application_service.update_application_status(
        db=db,
        application_id=application_id,
        status_data=status_data,
        current_user=current_user
    )


@router.post(
    "/{application_id}/reject",
    response_model=JobApplicationResponse,
    status_code=status.HTTP_200_OK,
    summary="Reject Candidate",
    description="Transitions the application status to REJECTED. Requires Recruiter or Admin role."
)
async def reject_candidate(
    application_id: str,
    payload: HireRejectPayload | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_hiring_team)
) -> JobApplicationResponse:
    """
    Mark a candidate as REJECTED for this job application.
    """
    from app.schemas.job_application import ApplicationStatus as AppStatus
    status_data = JobApplicationStatusUpdate(
        status=AppStatus.REJECTED,
        recruiter_notes=payload.recruiter_notes if payload else None,
        rejection_reason=payload.rejection_reason if payload else None,
    )
    return await application_service.update_application_status(
        db=db,
        application_id=application_id,
        status_data=status_data,
        current_user=current_user
    )
