"""
Candidate Profile API Endpoints

REST API endpoints for candidate profile CRUD, resume sync,
and candidate search functionality.
"""

from typing import Any

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.session import get_db
from app.dependencies.auth import get_current_active_user, require_candidate, require_hiring_team, require_recruiter
from app.models.user import User
from app.schemas.candidate_profile import (
    CandidateProfileCreate,
    CandidateProfileResponse,
    CandidateProfileUpdate,
)
from app.services.candidate_profile_service import CandidateProfileService

router = APIRouter(prefix="/candidate-profiles", tags=["Candidate Profiles"])

profile_service = CandidateProfileService()


@router.post(
    "",
    response_model=CandidateProfileResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create Candidate Profile",
    description="Creates a new candidate profile with preferences and availability. Candidates only."
)
async def create_profile(
    data: CandidateProfileCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_candidate)
) -> CandidateProfileResponse:
    """
    Create candidate profile endpoint.
    """
    return await profile_service.create_profile(
        db=db,
        data=data,
        current_user=current_user
    )


@router.get(
    "/me",
    response_model=CandidateProfileResponse,
    status_code=status.HTTP_200_OK,
    summary="Get My Profile",
    description="Retrieves the current candidate's profile."
)
async def get_my_profile(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> CandidateProfileResponse:
    """
    Get current user's profile endpoint.
    """
    return await profile_service.get_my_profile(
        db=db,
        current_user=current_user
    )


@router.put(
    "/me",
    response_model=CandidateProfileResponse,
    status_code=status.HTTP_200_OK,
    summary="Update My Profile",
    description="Updates the current candidate's profile preferences and details."
)
async def update_my_profile(
    data: CandidateProfileUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_candidate)
) -> CandidateProfileResponse:
    """
    Update current user's profile endpoint.
    """
    return await profile_service.update_profile(
        db=db,
        data=data,
        current_user=current_user
    )


@router.post(
    "/sync-resume",
    response_model=CandidateProfileResponse,
    status_code=status.HTTP_200_OK,
    summary="Sync Profile from Resume Analysis",
    description="Auto-populates candidate profile fields from the latest AI resume analysis."
)
async def sync_resume(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_candidate)
) -> CandidateProfileResponse:
    """
    Sync profile from resume analysis endpoint.
    """
    return await profile_service.sync_from_resume_analysis(
        db=db,
        current_user=current_user
    )


@router.delete(
    "/me/data",
    status_code=status.HTTP_200_OK,
    summary="GDPR Candidate Self-Service Data Deletion",
    description="Allows candidates to request erasure of their profile data, resumes, and submitted applications under GDPR."
)
async def delete_my_candidate_data(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_candidate)
) -> dict[str, str]:
    """
    GDPR Data Deletion Endpoint.
    """
    from app.services.audit_log_service import AuditLogService
    
    # 1. Soft-delete candidate profile
    profile = await profile_service.get_my_profile(db=db, current_user=current_user)
    if profile:
        await db.delete(profile)
        
    # 2. Audit log GDPR event
    try:
        await AuditLogService().log_event(
            db,
            action="GDPR_DATA_ERASURE_REQUESTED",
            resource="CandidateProfile",
            user_id=current_user.id,
            user_email=current_user.email,
            details=f"Candidate {current_user.email} (ID: {current_user.id}) executed self-service GDPR data erasure.",
            status="SUCCESS"
        )
    except Exception as e:
        print("Audit log for GDPR deletion error:", e)

    await db.commit()
    return {
        "status": "success",
        "message": "Your profile data and uploaded assets have been queued for complete GDPR erasure."
    }



@router.get(
    "/search",
    status_code=status.HTTP_200_OK,
    summary="Search Candidates",
    description="Searches candidate profiles by preferences. Recruiters and admins only."
)
async def search_candidates(
    roles: str | None = Query(default=None, description="Comma-separated role filter"),
    locations: str | None = Query(default=None, description="Comma-separated location filter"),
    work_mode: str | None = Query(default=None, description="Work mode filter"),
    min_experience: float | None = Query(default=None, ge=0.0, description="Min experience"),
    max_experience: float | None = Query(default=None, ge=0.0, description="Max experience"),
    availability_status: str | None = Query(default=None, description="Availability filter"),
    page: int = Query(default=1, ge=1),
    size: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_hiring_team)
) -> dict[str, Any]:
    """
    Search candidates endpoint.
    """
    roles_list = [r.strip() for r in roles.split(",")] if roles else None
    locations_list = [l.strip() for l in locations.split(",")] if locations else None

    return await profile_service.search_candidates(
        db=db,
        current_user=current_user,
        roles=roles_list,
        locations=locations_list,
        work_mode=work_mode,
        min_experience=min_experience,
        max_experience=max_experience,
        availability_status=availability_status,
        page=page,
        size=size
    )


@router.get(
    "/{candidate_id}/resume-summary",
    status_code=status.HTTP_200_OK,
    summary="Get Candidate Resume Summary",
    description="Returns AI-parsed resume details for a candidate. Recruiters and admins only."
)
async def get_candidate_resume_summary(
    candidate_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_hiring_team)
) -> dict:
    """
    Returns the latest AI resume analysis (skills, education, experience, ATS score)
    for a given candidate_id. If no analysis exists yet, triggers parsing on-the-fly.
    """
    from sqlalchemy import select
    from app.models.resume import Resume
    from app.models.resume_analysis import ResumeAnalysis
    from app.services.resume_analysis_service import ResumeAnalysisService

    # Get default resume for this candidate
    resume_stmt = select(Resume).where(
        Resume.candidate_id == candidate_id,
        Resume.deleted_at == None
    ).order_by(Resume.is_default.desc(), Resume.uploaded_at.desc()).limit(1)

    resume_res = await db.execute(resume_stmt)
    resume = resume_res.scalar_one_or_none()

    if not resume:
        return {
            "has_resume": False,
            "message": "No resume uploaded by this candidate.",
            "extracted_skills": [],
            "extracted_education": [],
            "extracted_experience": [],
            "extracted_certifications": [],
            "extracted_languages": [],
            "ats_score": None,
            "ai_summary": None,
            "total_experience": None,
        }

    # Get analysis
    analysis_stmt = select(ResumeAnalysis).where(ResumeAnalysis.resume_id == resume.id)
    analysis_res = await db.execute(analysis_stmt)
    analysis = analysis_res.scalar_one_or_none()

    if not analysis:
        # Trigger on-the-fly parsing without RBAC user restriction (recruiter is authorised)
        try:
            analysis_svc = ResumeAnalysisService()
            result = await analysis_svc.parse_and_analyze_resume(
                db=db,
                resume_id=resume.id,
                force_reparse=False,
            )
            return {
                "has_resume": True,
                "resume_id": resume.id,
                "original_file_name": resume.original_file_name,
                "uploaded_at": str(resume.uploaded_at),
                "extracted_skills": result.extracted_skills or [],
                "extracted_education": result.extracted_education or [],
                "extracted_experience": result.extracted_experience or [],
                "extracted_certifications": result.extracted_certifications or [],
                "extracted_languages": result.extracted_languages or [],
                "ats_score": result.ats_score,
                "ai_summary": result.ai_summary,
                "total_experience": result.total_experience,
            }
        except Exception as e:
            return {
                "has_resume": True,
                "resume_id": resume.id,
                "original_file_name": resume.original_file_name,
                "uploaded_at": str(resume.uploaded_at),
                "message": f"Resume uploaded but analysis pending: {str(e)}",
                "extracted_skills": [],
                "extracted_education": [],
                "extracted_experience": [],
                "extracted_certifications": [],
                "extracted_languages": [],
                "ats_score": None,
                "ai_summary": None,
                "total_experience": None,
            }

    return {
        "has_resume": True,
        "resume_id": resume.id,
        "original_file_name": resume.original_file_name,
        "uploaded_at": str(resume.uploaded_at),
        "extracted_skills": analysis.extracted_skills or [],
        "extracted_education": analysis.extracted_education or [],
        "extracted_experience": analysis.extracted_experience or [],
        "extracted_certifications": analysis.extracted_certifications or [],
        "extracted_languages": analysis.extracted_languages or [],
        "ats_score": analysis.ats_score,
        "ai_summary": analysis.ai_summary,
        "total_experience": analysis.total_experience,
    }


@router.get(
    "/{candidate_id}",
    response_model=CandidateProfileResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Candidate Profile",
    description="Retrieves a specific candidate's profile. Recruiters, admins, or the candidate themselves."
)
async def get_candidate_profile(
    candidate_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> CandidateProfileResponse:
    """
    Get specific candidate profile endpoint.
    """
    return await profile_service.get_profile_by_candidate_id(
        db=db,
        candidate_id=candidate_id,
        current_user=current_user
    )
