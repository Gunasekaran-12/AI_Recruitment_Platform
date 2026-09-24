"""
Candidate Match Repository

Handles database persistence and async queries for CandidateJobMatch entity.
Provides capabilities to save match records, retrieve ranked candidates for a job,
and fetch job recommendations for candidates.
"""

from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.candidate_job_match import CandidateJobMatch
from app.models.job import Job
from app.models.resume_analysis import ResumeAnalysis
from app.models.user import User


class CandidateMatchRepository:
    """
    Data access layer for Candidate-Job match operations.
    """

    async def get_by_id(
        self,
        db: AsyncSession,
        match_id: str
    ) -> CandidateJobMatch | None:
        """
        Retrieves a match record by UUID.
        """
        query = select(CandidateJobMatch).where(CandidateJobMatch.id == match_id)
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def get_by_candidate_and_job(
        self,
        db: AsyncSession,
        candidate_id: str,
        job_id: str
    ) -> CandidateJobMatch | None:
        """
        Retrieves existing match entry for a candidate and job pair.
        """
        query = select(CandidateJobMatch).where(
            CandidateJobMatch.candidate_id == candidate_id,
            CandidateJobMatch.job_id == job_id
        )
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def create_match(
        self,
        db: AsyncSession,
        match_data: dict
    ) -> CandidateJobMatch:
        """
        Persists a new CandidateJobMatch record.
        """
        match_entry = CandidateJobMatch(**match_data)
        db.add(match_entry)
        await db.commit()
        await db.refresh(match_entry)
        return match_entry

    async def update_match(
        self,
        db: AsyncSession,
        match_entry: CandidateJobMatch,
        update_data: dict
    ) -> CandidateJobMatch:
        """
        Updates an existing CandidateJobMatch instance.
        """
        for key, value in update_data.items():
            if hasattr(match_entry, key):
                setattr(match_entry, key, value)

        match_entry.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.commit()
        await db.refresh(match_entry)
        return match_entry

    async def create_or_update(
        self,
        db: AsyncSession,
        match_data: dict
    ) -> CandidateJobMatch:
        """
        Creates or updates candidate job match record based on candidate_id and job_id.
        """
        existing = await self.get_by_candidate_and_job(
            db=db,
            candidate_id=match_data["candidate_id"],
            job_id=match_data["job_id"]
        )
        if existing:
            return await self.update_match(db, existing, match_data)
        return await self.create_match(db, match_data)

    async def get_candidate_matches(
        self,
        db: AsyncSession,
        candidate_id: str,
        limit: int = 10
    ) -> list[CandidateJobMatch]:
        """
        Retrieves top job matches for a specific candidate ordered by match score.
        """
        query = (
            select(CandidateJobMatch)
            .where(CandidateJobMatch.candidate_id == candidate_id)
            .order_by(CandidateJobMatch.match_score.desc())
            .limit(limit)
        )
        result = await db.execute(query)
        return list(result.scalars().all())

    async def get_job_matches(
        self,
        db: AsyncSession,
        job_id: str,
        limit: int = 20
    ) -> list[CandidateJobMatch]:
        """
        Retrieves matched candidates for a job position ordered by match score.
        """
        query = (
            select(CandidateJobMatch)
            .where(CandidateJobMatch.job_id == job_id)
            .order_by(CandidateJobMatch.match_score.desc())
            .limit(limit)
        )
        result = await db.execute(query)
        return list(result.scalars().all())

    async def rank_candidates(
        self,
        db: AsyncSession,
        job_id: str,
        limit: int = 50
    ) -> list[dict]:
        """
        Retrieves candidate rankings for a job joined with Candidate, Resume Analysis,
        and CandidateProfile details.
        """
        from app.models.candidate_profile import CandidateProfile

        query = (
            select(
                CandidateJobMatch,
                User,
                ResumeAnalysis,
                CandidateProfile
            )
            .join(User, CandidateJobMatch.candidate_id == User.id)
            .outerjoin(ResumeAnalysis, CandidateJobMatch.resume_id == ResumeAnalysis.resume_id)
            .outerjoin(CandidateProfile, CandidateJobMatch.candidate_id == CandidateProfile.candidate_id)
            .where(CandidateJobMatch.job_id == job_id)
            .order_by(CandidateJobMatch.match_score.desc())
            .limit(limit)
        )
        result = await db.execute(query)
        rows = result.all()

        rankings = []
        for match_obj, user_obj, analysis_obj, profile_obj in rows:
            rankings.append({
                "candidate_id": user_obj.id,
                "name": f"{user_obj.first_name} {user_obj.last_name}".strip(),
                "email": user_obj.email,
                "headline": profile_obj.headline if profile_obj else None,
                "resume_score": analysis_obj.ats_score if analysis_obj else 0,
                "match_score": round(match_obj.match_score, 1),
                "skill_score": round(match_obj.skill_score, 1) if match_obj.skill_score else 0.0,
                "semantic_score": round(match_obj.semantic_score, 1) if match_obj.semantic_score else 0.0,
                "experience_score": round(match_obj.experience_score, 1) if match_obj.experience_score else 0.0,
                "matched_skills": match_obj.matched_skills or [],
                "missing_skills": match_obj.missing_skills or [],
                "experience_match": match_obj.experience_match,
                "recommendation": match_obj.recommendation,
                "is_shortlisted": match_obj.is_shortlisted,
                "skills": analysis_obj.extracted_skills if analysis_obj else []
            })

        return rankings

    async def shortlist_candidate(
        self,
        db: AsyncSession,
        match_id: str,
        shortlisted: bool = True
    ) -> CandidateJobMatch | None:
        """
        Toggles shortlist status on a match record.
        """
        match = await self.get_by_id(db, match_id=match_id)
        if not match:
            return None
        match.is_shortlisted = shortlisted
        match.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.commit()
        await db.refresh(match)
        return match

    async def get_all_candidates_with_resumes(
        self,
        db: AsyncSession,
        limit: int = 200
    ) -> list[dict]:
        """
        Retrieves all candidates who have uploaded resumes for batch matching.
        """
        from app.models.resume import Resume

        query = (
            select(User.id, Resume.id)
            .join(Resume, User.id == Resume.candidate_id)
            .where(Resume.is_default == True)
            .limit(limit)
        )
        result = await db.execute(query)
        rows = result.all()

        return [
            {"candidate_id": row[0], "resume_id": row[1]}
            for row in rows
        ]
