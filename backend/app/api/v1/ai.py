"""
AI Intelligence API Endpoints

REST API endpoints for AI resume parsing, candidate matching, ATS scoring,
resume improvement feedback, job recommendations, candidate rankings, and batch matching.
"""

from typing import Any

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies.auth import get_current_active_user, require_candidate, require_recruiter
from app.database.session import get_db
from app.models.user import User
from app.schemas.resume_analysis import (
    ATSScoreRequest,
    JobMatchRequest,
    JobMatchResponse,
    ResumeAnalysisResponse,
    ResumeFeedbackRequest,
    ResumeParseRequest,
)
from app.schemas.candidate_profile import (
    BatchMatchRequest,
)
from app.services.candidate_matching_service import CandidateMatchingService
from app.services.job_matching_service import JobMatchingService
from app.services.resume_analysis_service import ResumeAnalysisService

router = APIRouter(prefix="/ai", tags=["AI Engine & Matching"])

analysis_service = ResumeAnalysisService()
matching_service = CandidateMatchingService()
job_matching_service = JobMatchingService()


@router.post(
    "/parse-resume",
    response_model=ResumeAnalysisResponse,
    status_code=status.HTTP_200_OK,
    summary="Parse Resume using AI",
    description="Parses uploaded resume using Gemini/OpenAI API or high-accuracy NLP fallback to extract skills, education, and experience."
)
async def parse_resume(
    request: ResumeParseRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> ResumeAnalysisResponse:
    """
    AI Parse Resume Endpoint.
    """
    return await analysis_service.parse_and_analyze_resume(
        db=db,
        resume_id=request.resume_id,
        force_reparse=request.force_reparse,
        current_user=current_user
    )


@router.post(
    "/match-job",
    response_model=JobMatchResponse,
    status_code=status.HTTP_200_OK,
    summary="Match Candidate with Job",
    description="Evaluates candidate resume against job requirements to produce match percentage, matching/missing skills, and ranking score."
)
async def match_job(
    request: JobMatchRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> JobMatchResponse:
    """
    Match Job & Candidate Endpoint.
    """
    return await matching_service.match_job_with_candidate(
        db=db,
        job_id=request.job_id,
        resume_id=request.resume_id,
        current_user=current_user
    )


@router.post(
    "/ats-score",
    status_code=status.HTTP_200_OK,
    summary="Calculate Resume ATS Score",
    description="Evaluates resume against Applicant Tracking System formatting metrics to return a 0-100 ATS compatibility score."
)
async def get_ats_score(
    request: ATSScoreRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> dict[str, Any]:
    """
    ATS Score Evaluation Endpoint.
    """
    analysis = await analysis_service.parse_and_analyze_resume(
        db=db,
        resume_id=request.resume_id,
        current_user=current_user
    )
    return {
        "resume_id": request.resume_id,
        "ats_score": analysis.ats_score,
        "status": "success"
    }


@router.post(
    "/resume-feedback",
    status_code=status.HTTP_200_OK,
    summary="Generate AI Resume Feedback",
    description="Provides detailed AI recommendations, strengths, and missing resume sections."
)
async def get_resume_feedback(
    request: ResumeFeedbackRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> dict[str, Any]:
    """
    Resume Feedback Endpoint.
    """
    analysis = await analysis_service.parse_and_analyze_resume(
        db=db,
        resume_id=request.resume_id,
        current_user=current_user
    )
    return {
        "resume_id": request.resume_id,
        "ai_feedback": analysis.ai_feedback,
        "ai_summary": analysis.ai_summary
    }


@router.get(
    "/resume-analysis/{resume_id}",
    response_model=ResumeAnalysisResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Stored Resume Analysis",
    description="Retrieves existing parsed resume analysis by resume ID."
)
async def get_resume_analysis(
    resume_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> ResumeAnalysisResponse:
    """
    Get stored analysis endpoint.
    """
    return await analysis_service.get_analysis_by_resume_id(
        db=db,
        resume_id=resume_id,
        current_user=current_user
    )


@router.get(
    "/job-match/{job_id}/{candidate_id}",
    response_model=JobMatchResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Specific Candidate Job Match",
    description="Evaluates a specific candidate's default resume against a job description."
)
async def get_job_candidate_match(
    job_id: str,
    candidate_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> JobMatchResponse:
    """
    Candidate & Job Match Endpoint.
    """
    return await matching_service.match_job_with_candidate(
        db=db,
        job_id=job_id,
        candidate_id=candidate_id,
        current_user=current_user
    )


# ==================== Phase 11: Recommendation & Ranking Endpoints ====================


@router.get(
    "/recommendations",
    status_code=status.HTTP_200_OK,
    summary="Get AI Job Recommendations",
    description="Returns personalized job recommendations for the current candidate based on resume analysis and semantic matching."
)
async def get_recommendations(
    limit: int = Query(default=10, ge=1, le=50, description="Max recommendations to return"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_candidate)
) -> list[dict[str, Any]]:
    """
    Candidate Job Recommendations Endpoint.
    """
    return await job_matching_service.get_candidate_recommendations(
        db=db,
        current_user=current_user,
        limit=limit
    )


@router.get(
    "/ranked-candidates/{job_id}",
    status_code=status.HTTP_200_OK,
    summary="Get Ranked Candidates for Job",
    description="Returns a ranked list of candidates for a specific job posting. Recruiters and admins only."
)
async def get_ranked_candidates(
    job_id: str,
    limit: int = Query(default=50, ge=1, le=200, description="Max candidates to return"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter)
) -> list[dict[str, Any]]:
    """
    Ranked Candidates for Job Endpoint.
    """
    return await job_matching_service.get_ranked_candidates_for_job(
        db=db,
        job_id=job_id,
        current_user=current_user,
        limit=limit
    )


@router.post(
    "/batch-match",
    status_code=status.HTTP_200_OK,
    summary="Batch Match Candidates for Job",
    description="Evaluates all candidates with uploaded resumes against a specific job posting. Creates or updates match records. Recruiters and admins only."
)
async def batch_match_candidates(
    request: BatchMatchRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter)
) -> dict[str, Any]:
    """
    Batch Match Candidates Endpoint.
    """
    return await job_matching_service.batch_match_candidates_for_job(
        db=db,
        job_id=request.job_id,
        current_user=current_user,
        limit=request.limit
    )


@router.put(
    "/shortlist/{match_id}",
    status_code=status.HTTP_200_OK,
    summary="Shortlist/Unshortlist Candidate",
    description="Toggles the shortlist flag on a candidate match record. Recruiters and admins only."
)
async def shortlist_candidate(
    match_id: str,
    shortlisted: bool = Query(default=True, description="Set shortlist status"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter)
) -> dict[str, Any]:
    """
    Shortlist Candidate Endpoint.
    """
    return await job_matching_service.shortlist_candidate(
        db=db,
        match_id=match_id,
        shortlisted=shortlisted,
        current_user=current_user
    )
