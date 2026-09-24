"""
Resume Management API Endpoints

REST API endpoints for uploading, downloading (streaming FileResponse), setting defaults,
retrieving, updating metadata, and archiving resumes.
"""

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies.auth import get_current_active_user, require_candidate
from app.database.session import get_db
from app.models.user import User
from app.schemas.resume import (
    PaginatedResumeResponse,
    ResumeResponse,
    ResumeUpdate,
)
from app.services.resume_service import ResumeService

router = APIRouter(prefix="/resumes", tags=["Resumes"])

resume_service = ResumeService()


@router.post(
    "/upload",
    response_model=ResumeResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload Candidate Resume",
    description="Accepts PDF and DOCX files. Automatically validates types, sizes, and manages version counts."
)
async def upload_resume(
    file: UploadFile = File(..., description="Select file payload (PDF or DOCX)"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_candidate)
) -> ResumeResponse:
    """
    Multipart upload resume file endpoint.
    """
    return await resume_service.upload_resume(
        db=db,
        file=file,
        current_user=current_user
    )


@router.get(
    "",
    response_model=PaginatedResumeResponse,
    status_code=status.HTTP_200_OK,
    summary="Get My Resumes List",
    description="Retrieves a list of candidate's uploaded resumes."
)
async def get_my_resumes(
    page: int = Query(default=1, ge=1),
    size: int = Query(default=10, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_candidate)
) -> PaginatedResumeResponse:
    """
    Get current user's resumes metadata.
    """
    return await resume_service.list_my_resumes(
        db=db,
        page=page,
        size=size,
        current_user=current_user
    )


@router.get(
    "/{resume_id}",
    response_model=ResumeResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Resume Metadata Details",
    description="Fetches properties of a resume. Candidates can see own; recruiters/admins see if attached to application."
)
async def get_resume(
    resume_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> ResumeResponse:
    """
    Get resume metadata by ID.
    """
    return await resume_service.get_resume_by_id(
        db=db,
        resume_id=resume_id,
        current_user=current_user
    )


@router.put(
    "/{resume_id}",
    response_model=ResumeResponse,
    status_code=status.HTTP_200_OK,
    summary="Update Resume Metadata Info",
    description="Updates descriptive traits of resume such as display name. Owner Candidate only."
)
async def update_resume(
    resume_id: str,
    update_data: ResumeUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> ResumeResponse:
    """
    Update resume properties.
    """
    return await resume_service.update_resume(
        db=db,
        resume_id=resume_id,
        update_data=update_data,
        current_user=current_user
    )


@router.delete(
    "/{resume_id}",
    status_code=status.HTTP_200_OK,
    summary="Soft Delete / Archive Resume",
    description="Soft deletes candidate's uploaded resume entry."
)
async def delete_resume(
    resume_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> dict[str, str]:
    """
    Archive resume endpoint.
    """
    return await resume_service.delete_resume(
        db=db,
        resume_id=resume_id,
        current_user=current_user
    )


@router.patch(
    "/{resume_id}/default",
    response_model=ResumeResponse,
    status_code=status.HTTP_200_OK,
    summary="Set Primary Default Resume",
    description="Sets target resume as candidate's default. Unsets all candidate's other default resumes."
)
async def set_default_resume(
    resume_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_candidate)
) -> ResumeResponse:
    """
    Make default resume endpoint.
    """
    return await resume_service.set_default_resume(
        db=db,
        resume_id=resume_id,
        current_user=current_user
    )


@router.get(
    "/{resume_id}/download",
    response_class=FileResponse,
    status_code=status.HTTP_200_OK,
    summary="Download Resume File",
    description="Streams resume file download to candidate owner, admin, or review recruiter."
)
async def download_resume(
    resume_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> FileResponse:
    """
    Download/Stream physical resume file response.
    """
    file_path, original_name = await resume_service.download_resume_file(
        db=db,
        resume_id=resume_id,
        current_user=current_user
    )
    return FileResponse(
        path=file_path,
        filename=original_name,
        media_type="application/octet-stream"
    )


@router.post(
    "/{resume_id}/analyze",
    status_code=status.HTTP_200_OK,
    summary="Analyze Resume AI",
    description="Fetches resume, extracts text if needed, executes AI analysis, stores results, and returns analysis object."
)
async def analyze_resume(
    resume_id: str,
    force_reparse: bool = Query(default=False, description="Force AI re-analysis bypassing cache"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    """
    Analyze Candidate Resume Endpoint.
    """
    from app.services.resume_analysis_service import ResumeAnalysisService
    analysis_service = ResumeAnalysisService()
    return await analysis_service.parse_and_analyze_resume(
        db=db,
        resume_id=resume_id,
        force_reparse=force_reparse,
        current_user=current_user
    )
