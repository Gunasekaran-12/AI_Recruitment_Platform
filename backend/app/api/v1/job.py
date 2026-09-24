"""
Job API Endpoints

REST API endpoints for creating, retrieving, searching, updating, publishing, closing, reopening,
and soft deleting jobs.
"""

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies.auth import get_current_active_user, get_optional_active_user, require_recruiter
from app.database.session import get_db
from app.models.user import User
from app.schemas.job import (
    JobCreate,
    JobResponse,
    JobUpdate,
    PaginatedJobResponse,
)
from app.services.job_service import JobService

router = APIRouter(prefix="/jobs", tags=["Jobs"])

job_service = JobService()


@router.post(
    "",
    response_model=JobResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create New Job Posting",
    description="Posts a new job in draft status. Requires Recruiter or Admin role."
)
async def create_job(
    job_data: JobCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter)
) -> JobResponse:
    """
    Create Job Endpoint.
    """
    return await job_service.create_job(
        db=db,
        job_data=job_data,
        current_user=current_user
    )


@router.get(
    "/search",
    response_model=PaginatedJobResponse,
    status_code=status.HTTP_200_OK,
    summary="Search Job Postings",
    description="Search active jobs across title, description, requirements, and location."
)
async def search_jobs(
    q: str | None = Query(default=None, alias="keyword", description="Search keyword query"),
    location: str | None = Query(default=None, description="Location query"),
    company_id: str | None = Query(default=None, alias="company", description="Company ID filter"),
    work_mode: str | None = Query(default=None, description="Work mode (remote, hybrid, on_site)"),
    employment_type: str | None = Query(default=None, description="Employment type"),
    experience_level: str | None = Query(default=None, description="Experience level"),
    salary: int | None = Query(default=None, description="Minimum salary filter"),
    page: int = Query(default=1, ge=1, description="Page number"),
    size: int = Query(default=10, ge=1, le=100, description="Items per page"),
    sort: str = Query(default="created_at", description="Sort field"),
    order: str = Query(default="desc",  pattern="^(asc|desc)$", description="Sort direction"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> PaginatedJobResponse:
    """
    Search Jobs Endpoint.
    """
    return await job_service.search_and_list_jobs(
        db=db,
        page=page,
        size=size,
        keyword=q,
        location=location,
        company_id=company_id,
        work_mode=work_mode,
        employment_type=employment_type,
        experience_level=experience_level,
        salary_min=salary,
        sort=sort,
        order=order,
        current_user=current_user
    )


@router.get(
    "/recommendations",
    status_code=status.HTTP_200_OK,
    summary="Get Candidate Job Recommendations",
    description="Returns personalized job recommendations for the logged-in candidate ranked by AI match score."
)
async def get_job_recommendations(
    limit: int = Query(default=10, ge=1, le=50, description="Max recommendations to return"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    """
    Candidate Job Recommendation Endpoint.
    """
    from app.services.job_matching_service import JobMatchingService
    matching_service = JobMatchingService()
    return await matching_service.get_candidate_recommendations(
        db=db,
        current_user=current_user,
        limit=limit
    )


@router.get(
    "",
    response_model=PaginatedJobResponse,
    status_code=status.HTTP_200_OK,
    summary="List All Jobs",
    description="Lists job postings with comprehensive filtering, sorting, and pagination."
)
async def list_jobs(
    page: int = Query(default=1, ge=1, description="Page number"),
    size: int = Query(default=10, ge=1, le=100, description="Items per page"),
    limit: int | None = Query(default=None, ge=1, le=100, description="Alias for size"),
    offset: int | None = Query(default=None, ge=0, description="Offset override"),
    keyword: str | None = Query(default=None, description="Keyword search query"),
    location: str | None = Query(default=None, description="Filter by location"),
    company: str | None = Query(default=None, description="Filter by Company ID"),
    recruiter_id: str | None = Query(default=None, description="Filter by Recruiter ID"),
    salary: int | None = Query(default=None, description="Minimum salary expectation"),
    work_mode: str | None = Query(default=None, description="Filter by work mode"),
    employment_type: str | None = Query(default=None, description="Filter by employment type"),
    experience_level: str | None = Query(default=None, description="Filter by experience level"),
    status: str | None = Query(default=None, description="Filter by status (published, draft, closed)"),
    is_featured: bool | None = Query(default=None, description="Filter by featured flag"),
    sorting: str = Query(default="created_at", alias="sort", description="Sort field"),
    order: str = Query(default="desc", pattern="^(asc|desc)$", description="Sort direction (asc/desc)"),
    db: AsyncSession = Depends(get_db),
    current_user: User | None = Depends(get_optional_active_user)
) -> PaginatedJobResponse:
    """
    List Jobs Endpoint.
    """
    effective_size = limit if limit is not None else size
    effective_page = (offset // effective_size + 1) if offset is not None and effective_size > 0 else page

    return await job_service.search_and_list_jobs(
        db=db,
        page=effective_page,
        size=effective_size,
        keyword=keyword,
        location=location,
        company_id=company,
        recruiter_id=recruiter_id,
        work_mode=work_mode,
        employment_type=employment_type,
        experience_level=experience_level,
        salary_min=salary,
        status_filter=status,
        is_featured=is_featured,
        sort=sorting,
        order=order,
        current_user=current_user
    )


@router.get(
    "/{job_id}",
    response_model=JobResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Job Details",
    description="Retrieves single job position details and increments view count."
)
async def get_job(
    job_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> JobResponse:
    """
    Get Job Endpoint.
    """
    return await job_service.get_job_by_id(
        db=db,
        job_id=job_id,
        current_user=current_user
    )


@router.put(
    "/{job_id}",
    response_model=JobResponse,
    status_code=status.HTTP_200_OK,
    summary="Update Job Posting",
    description="Updates job details. Requires Admin role or ownership (posted by Recruiter)."
)
async def update_job(
    job_id: str,
    update_data: JobUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> JobResponse:
    """
    Update Job Endpoint.
    """
    return await job_service.update_job(
        db=db,
        job_id=job_id,
        update_data=update_data,
        current_user=current_user
    )


@router.delete(
    "/{job_id}",
    status_code=status.HTTP_200_OK,
    summary="Soft Delete Job Posting",
    description="Soft deletes a job posting. Requires Recruiter or Admin role."
)
async def delete_job(
    job_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter)
) -> dict[str, str]:
    """
    Soft Delete Job Endpoint.
    """
    return await job_service.soft_delete_job(
        db=db,
        job_id=job_id,
        current_user=current_user
    )


@router.patch(
    "/{job_id}/publish",
    response_model=JobResponse,
    status_code=status.HTTP_200_OK,
    summary="Publish Job Posting",
    description="Transitions job status from draft/closed to published, making it visible to candidates."
)
@router.put(
    "/{job_id}/publish",
    response_model=JobResponse,
    status_code=status.HTTP_200_OK,
    include_in_schema=False
)
async def publish_job(
    job_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter)
) -> JobResponse:
    """
    Publish Job Endpoint.
    """
    return await job_service.publish_job(
        db=db,
        job_id=job_id,
        current_user=current_user
    )


@router.patch(
    "/{job_id}/close",
    response_model=JobResponse,
    status_code=status.HTTP_200_OK,
    summary="Close Job Posting",
    description="Closes an active job posting so it no longer accepts new applications."
)
@router.put(
    "/{job_id}/close",
    response_model=JobResponse,
    status_code=status.HTTP_200_OK,
    include_in_schema=False
)
async def close_job(
    job_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter)
) -> JobResponse:
    """
    Close Job Endpoint.
    """
    return await job_service.close_job(
        db=db,
        job_id=job_id,
        current_user=current_user
    )


@router.patch(
    "/{job_id}/reopen",
    response_model=JobResponse,
    status_code=status.HTTP_200_OK,
    summary="Reopen Closed Job Posting",
    description="Reopens a closed job posting back to published status."
)
@router.put(
    "/{job_id}/reopen",
    response_model=JobResponse,
    status_code=status.HTTP_200_OK,
    include_in_schema=False
)
async def reopen_job(
    job_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter)
) -> JobResponse:
    """
    Reopen Job Endpoint.
    """
    return await job_service.reopen_job(
        db=db,
        job_id=job_id,
        current_user=current_user
    )
