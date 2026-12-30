"""
Resume Analysis Service

Orchestrates resume text extraction, AI parsing, database caching, ATS scoring,
and feedback generation.
"""

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User, UserRole
from app.repositories.job_application_repository import JobApplicationRepository
from app.repositories.resume_analysis_repository import ResumeAnalysisRepository
from app.repositories.resume_repository import ResumeRepository
from app.schemas.resume_analysis import ResumeAnalysisResponse
from app.services.ai_service import AIService


class ResumeAnalysisService:
    """
    Service layer managing ResumeAnalysis database records and AI pipeline operations.
    """

    def __init__(
        self,
        analysis_repo: ResumeAnalysisRepository | None = None,
        resume_repo: ResumeRepository | None = None,
        application_repo: JobApplicationRepository | None = None,
        ai_service: AIService | None = None
    ):
        self.analysis_repo = analysis_repo or ResumeAnalysisRepository()
        self.resume_repo = resume_repo or ResumeRepository()
        self.application_repo = application_repo or JobApplicationRepository()
        self.ai_service = ai_service or AIService()

    async def parse_and_analyze_resume(
        self,
        db: AsyncSession,
        resume_id: str,
        force_reparse: bool = False,
        current_user: User | None = None
    ) -> ResumeAnalysisResponse:
        """
        Parses resume file using AI. Checks cache to avoid duplicate parsing unless force_reparse=True.
        """
        resume = await self.resume_repo.get_by_id(db, resume_id=resume_id)
        if not resume:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Resume not found."
            )

        if current_user:
            await self._verify_resume_access(db, resume, current_user)

        # Check existing cached analysis
        existing_analysis = await self.analysis_repo.get_by_resume_id(db, resume_id=resume.id)
        if existing_analysis and not force_reparse:
            return ResumeAnalysisResponse.model_validate(existing_analysis)

        # Use stored extracted text or extract text from disk file
        text = resume.extracted_text
        if not text:
            from app.services.resume_parser_service import ResumeParserService
            parser_service = ResumeParserService()
            text = parser_service.extract_resume_text(resume.file_path, resume.file_type)
            if text:
                await self.resume_repo.update(db, resume, {"extracted_text": text, "status": "parsed"})

        # Execute AI Parsing
        parsed_data = self.ai_service.parse_resume_with_ai(text)
        ats_score = self.ai_service.compute_ats_score(text, parsed_data)
        feedback = self.ai_service.generate_ai_feedback(text, parsed_data)

        analysis_dict = {
            "resume_id": resume.id,
            "extracted_skills": parsed_data.get("skills", []),
            "extracted_education": parsed_data.get("education", []),
            "extracted_experience": parsed_data.get("experience", []),
            "extracted_projects": parsed_data.get("projects", []),
            "extracted_certifications": parsed_data.get("certifications", []),
            "extracted_languages": parsed_data.get("languages", []),
            "total_experience": parsed_data.get("total_experience", 0.0),
            "ats_score": ats_score,
            "match_score": 0,
            "ai_summary": parsed_data.get("ai_summary", ""),
            "ai_feedback": feedback
        }

        if existing_analysis:
            analysis = await self.analysis_repo.update(db, existing_analysis, analysis_dict)
        else:
            analysis = await self.analysis_repo.create(db, analysis_dict)

        return ResumeAnalysisResponse.model_validate(analysis)

    async def get_analysis_by_resume_id(
        self,
        db: AsyncSession,
        resume_id: str,
        current_user: User
    ) -> ResumeAnalysisResponse:
        """
        Retrieves saved analysis by resume ID.
        """
        resume = await self.resume_repo.get_by_id(db, resume_id=resume_id)
        if not resume:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Resume not found."
            )

        await self._verify_resume_access(db, resume, current_user)

        analysis = await self.analysis_repo.get_by_resume_id(db, resume_id=resume.id)
        if not analysis:
            # Generate on the fly
            return await self.parse_and_analyze_resume(db, resume_id=resume.id, current_user=current_user)

        return ResumeAnalysisResponse.model_validate(analysis)

    async def _verify_resume_access(self, db: AsyncSession, resume: any, user: User) -> None:
        """Verify access control across candidate owner, assigned recruiter, and hiring leadership."""
        from sqlalchemy import select
        from app.models.job_application import JobApplication

        user_role_str = (user.role.value if hasattr(user.role, "value") else str(user.role)).lower()
        if user_role_str in {UserRole.ADMIN.value, UserRole.HR_MANAGER.value, UserRole.HIRING_MANAGER.value} or str(resume.candidate_id) == str(user.id):
            return

        if user_role_str == UserRole.RECRUITER.value:
            stmt = select(JobApplication.id).where(
                JobApplication.resume_id == resume.id,
                JobApplication.recruiter_id == str(user.id),
                JobApplication.deleted_at.is_(None),
            ).limit(1)
            res = await db.execute(stmt)
            if res.scalar_one_or_none() is not None:
                return

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view analysis for this resume."
        )
