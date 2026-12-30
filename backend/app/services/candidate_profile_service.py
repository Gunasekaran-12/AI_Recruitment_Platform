"""
Candidate Profile Service

Business logic for candidate profile management including CRUD operations,
profile completeness calculation, and resume analysis synchronization.
"""

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User, UserRole
from app.repositories.candidate_profile_repository import CandidateProfileRepository
from app.repositories.resume_analysis_repository import ResumeAnalysisRepository
from app.repositories.resume_repository import ResumeRepository
from app.schemas.candidate_profile import (
    CandidateProfileCreate,
    CandidateProfileResponse,
    CandidateProfileUpdate,
)


class CandidateProfileService:
    """
    Business logic layer for Candidate Profile operations.
    """

    def __init__(
        self,
        profile_repo: CandidateProfileRepository | None = None,
        resume_repo: ResumeRepository | None = None,
        analysis_repo: ResumeAnalysisRepository | None = None
    ):
        self.profile_repo = profile_repo or CandidateProfileRepository()
        self.resume_repo = resume_repo or ResumeRepository()
        self.analysis_repo = analysis_repo or ResumeAnalysisRepository()

    async def create_profile(
        self,
        db: AsyncSession,
        data: CandidateProfileCreate,
        current_user: User
    ) -> CandidateProfileResponse:
        """
        Creates a new candidate profile for the current user.
        """
        # Only candidates can create profiles
        user_role = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
        if user_role != UserRole.CANDIDATE.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only candidates can create a profile."
            )

        # Check for existing profile
        existing = await self.profile_repo.get_by_candidate_id(db, candidate_id=current_user.id)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Candidate profile already exists. Use update instead."
            )

        profile_data = data.model_dump()
        profile_data["candidate_id"] = current_user.id

        # Calculate initial completeness
        profile_data["profile_completeness"] = self._calculate_completeness(profile_data)

        profile = await self.profile_repo.create(db, profile_data)
        return CandidateProfileResponse.model_validate(profile)

    async def get_my_profile(
        self,
        db: AsyncSession,
        current_user: User
    ) -> CandidateProfileResponse:
        """
        Retrieves the current user's candidate profile.
        """
        profile = await self.profile_repo.get_by_candidate_id(db, candidate_id=current_user.id)
        if not profile:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Candidate profile not found. Please create one first."
            )
        return CandidateProfileResponse.model_validate(profile)

    async def get_profile_by_candidate_id(
        self,
        db: AsyncSession,
        candidate_id: str,
        current_user: User
    ) -> CandidateProfileResponse:
        """
        Retrieves a candidate profile by candidate ID. Accessible by recruiter/admin.
        """
        user_role = (current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)).lower()
        if user_role not in (UserRole.ADMIN.value, UserRole.RECRUITER.value, UserRole.HR_MANAGER.value, UserRole.HIRING_MANAGER.value) and str(current_user.id) != str(candidate_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to view this profile."
            )

        profile = await self.profile_repo.get_by_candidate_id(db, candidate_id=candidate_id)
        if not profile:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Candidate profile not found."
            )
        return CandidateProfileResponse.model_validate(profile)

    async def update_profile(
        self,
        db: AsyncSession,
        data: CandidateProfileUpdate,
        current_user: User
    ) -> CandidateProfileResponse:
        """
        Updates the current user's candidate profile.
        """
        profile = await self.profile_repo.get_by_candidate_id(db, candidate_id=current_user.id)
        if not profile:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Candidate profile not found. Please create one first."
            )

        update_data = data.model_dump(exclude_unset=True)

        # Recalculate completeness after update
        merged = {
            "headline": profile.headline,
            "bio": profile.bio,
            "preferred_roles": profile.preferred_roles,
            "preferred_locations": profile.preferred_locations,
            "preferred_work_mode": profile.preferred_work_mode,
            "preferred_salary_min": profile.preferred_salary_min,
            "preferred_salary_max": profile.preferred_salary_max,
            "total_experience_years": profile.total_experience_years,
            "availability_status": profile.availability_status,
        }
        merged.update(update_data)
        update_data["profile_completeness"] = self._calculate_completeness(merged)

        profile = await self.profile_repo.update(db, profile, update_data)
        return CandidateProfileResponse.model_validate(profile)

    async def sync_from_resume_analysis(
        self,
        db: AsyncSession,
        current_user: User
    ) -> CandidateProfileResponse:
        """
        Syncs candidate profile from the latest resume analysis data.
        Auto-populates total_experience_years from the analysis.
        """
        user_role = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
        if user_role != UserRole.CANDIDATE.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only candidates can sync profile from resume."
            )

        # Get the latest resume
        resume = await self.resume_repo.get_default_resume(db, candidate_id=current_user.id)
        if not resume:
            resumes, _ = await self.resume_repo.list_by_candidate(db, current_user.id, page=1, size=1)
            if resumes:
                resume = resumes[0]

        if not resume:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No resume found. Upload a resume first."
            )

        # Get analysis
        analysis = await self.analysis_repo.get_by_resume_id(db, resume_id=resume.id)
        if not analysis:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Resume has not been analyzed yet. Run AI analysis first."
            )

        # Build sync data
        sync_data = {}
        if analysis.total_experience and analysis.total_experience > 0:
            sync_data["total_experience_years"] = analysis.total_experience

        if analysis.ai_summary:
            sync_data["bio"] = analysis.ai_summary

        # Get or create profile
        profile = await self.profile_repo.get_by_candidate_id(db, candidate_id=current_user.id)
        if not profile:
            profile_data = {
                "candidate_id": current_user.id,
                **sync_data
            }
            profile_data["profile_completeness"] = self._calculate_completeness(profile_data)
            profile = await self.profile_repo.create(db, profile_data)
        else:
            sync_data["profile_completeness"] = self._calculate_completeness({
                "headline": profile.headline,
                "bio": sync_data.get("bio", profile.bio),
                "preferred_roles": profile.preferred_roles,
                "preferred_locations": profile.preferred_locations,
                "preferred_work_mode": profile.preferred_work_mode,
                "preferred_salary_min": profile.preferred_salary_min,
                "preferred_salary_max": profile.preferred_salary_max,
                "total_experience_years": sync_data.get("total_experience_years", profile.total_experience_years),
                "availability_status": profile.availability_status,
            })
            profile = await self.profile_repo.update(db, profile, sync_data)

        return CandidateProfileResponse.model_validate(profile)

    async def search_candidates(
        self,
        db: AsyncSession,
        current_user: User,
        roles: list[str] | None = None,
        locations: list[str] | None = None,
        work_mode: str | None = None,
        min_experience: float | None = None,
        max_experience: float | None = None,
        availability_status: str | None = None,
        page: int = 1,
        size: int = 20
    ) -> dict:
        """
        Searches candidate profiles. Available to recruiters and admins.
        """
        user_role = (current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)).lower()
        if user_role not in (UserRole.ADMIN.value, UserRole.RECRUITER.value, UserRole.HR_MANAGER.value, UserRole.HIRING_MANAGER.value):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only hiring team members and admins can search candidates."
            )

        profiles, total = await self.profile_repo.search_candidates(
            db=db,
            roles=roles,
            locations=locations,
            work_mode=work_mode,
            min_experience=min_experience,
            max_experience=max_experience,
            availability_status=availability_status,
            page=page,
            size=size
        )

        return {
            "items": [CandidateProfileResponse.model_validate(p) for p in profiles],
            "total": total,
            "page": page,
            "size": size
        }

    def _calculate_completeness(self, data: dict) -> int:
        """
        Calculates profile completeness as a 0-100 percentage.
        """
        fields = [
            ("headline", 15),
            ("bio", 15),
            ("preferred_roles", 15),
            ("preferred_locations", 10),
            ("preferred_work_mode", 10),
            ("preferred_salary_min", 5),
            ("preferred_salary_max", 5),
            ("total_experience_years", 15),
            ("availability_status", 10),
        ]

        score = 0
        for field, weight in fields:
            value = data.get(field)
            if value is not None:
                if isinstance(value, str) and value.strip():
                    score += weight
                elif isinstance(value, (int, float)) and value > 0:
                    score += weight
                elif isinstance(value, list) and len(value) > 0:
                    score += weight
                elif isinstance(value, str) and field == "availability_status":
                    score += weight

        return min(100, score)
