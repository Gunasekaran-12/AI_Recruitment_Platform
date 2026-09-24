"""
Job Matching Service

Orchestrates candidate-job recommendation logic, Sentence Transformer vector embeddings,
Cosine Similarity scoring, candidate rankings for recruiters, and database match persistence.
"""

import logging
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User, UserRole
from app.repositories.candidate_match_repository import CandidateMatchRepository
from app.repositories.job_repository import JobRepository
from app.repositories.resume_analysis_repository import ResumeAnalysisRepository
from app.repositories.resume_repository import ResumeRepository

logger = logging.getLogger(__name__)


class JobMatchingService:
    """
    Core AI business logic service for Job Recommendations and Candidate Rankings.
    """

    def __init__(
        self,
        match_repo: CandidateMatchRepository | None = None,
        job_repo: JobRepository | None = None,
        resume_repo: ResumeRepository | None = None,
        analysis_repo: ResumeAnalysisRepository | None = None
    ):
        self.match_repo = match_repo or CandidateMatchRepository()
        self.job_repo = job_repo or JobRepository()
        self.resume_repo = resume_repo or ResumeRepository()
        self.analysis_repo = analysis_repo or ResumeAnalysisRepository()

    async def generate_match_for_candidate_and_job(
        self,
        db: AsyncSession,
        candidate_id: str,
        job_id: str,
        resume_id: str | None = None
    ) -> dict[str, Any]:
        """
        Calculates and persists AI match score, matched skills, missing skills between candidate and job.
        """
        # 1. Fetch Job
        job = await self.job_repo.get_by_id(db, job_id=job_id)
        if not job or job.deleted_at is not None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job position not found."
            )

        # 2. Resolve Candidate Resume
        if resume_id:
            resume = await self.resume_repo.get_by_id(db, resume_id=resume_id)
        else:
            resume = await self.resume_repo.get_default_resume(db, candidate_id=candidate_id)

        if not resume:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Candidate resume not found for matching."
            )

        # 3. Fetch Resume Analysis
        analysis = await self.analysis_repo.get_by_resume_id(db, resume_id=resume.id)
        if not analysis:
            # Fallback empty profile values
            candidate_skills = []
            total_exp = 0.0
            ats_score = 50
            summary = ""
        else:
            candidate_skills = analysis.extracted_skills or []
            total_exp = analysis.total_experience or 0.0
            ats_score = analysis.ats_score or 50
            summary = analysis.ai_summary or ""

        # 4. Extract Job Skills & Requirements
        job_skills = set(job.skills or [])
        if not job_skills and job.description:
            for word in job.description.replace(",", " ").split():
                if len(word) >= 3 and word.isalpha():
                    job_skills.add(word.title())

        c_skills_set = set(candidate_skills)

        matching_skills = list(job_skills.intersection(c_skills_set))
        missing_skills = list(job_skills.difference(c_skills_set))

        # Skill Set Overlap Score
        skill_score = (len(matching_skills) / len(job_skills) * 100.0) if job_skills else 75.0

        # Vector Embedding Similarity (Sentence Transformers / TF-IDF Cosine)
        cand_text = f"{resume.extracted_text or ''} {' '.join(candidate_skills)} {summary}"
        job_text = f"{job.title} {job.description or ''} {job.requirements or ''} {' '.join(job.skills or [])}"
        
        semantic_sim = self._calculate_cosine_similarity(cand_text, job_text)

        # Experience Match Check
        req_exp_map = {"entry": 0, "mid": 2, "senior": 5, "lead": 8, "executive": 10}
        min_exp = req_exp_map.get((job.experience_level or "mid").lower(), 2)
        exp_match = total_exp >= min_exp
        exp_score = 100.0 if exp_match else max(40.0, (total_exp / max(1, min_exp)) * 100.0)

        # Final Match Score (60% skill & vector similarity + 40% experience & quality)
        blended_skills = (0.5 * skill_score) + (0.5 * semantic_sim)
        match_score = round(min(100.0, max(0.0, (0.7 * blended_skills) + (0.3 * exp_score))), 1)

        # Generate recommendation
        if match_score >= 80:
            recommendation = "Highly Recommended: Candidate meets or exceeds skill and experience requirements."
        elif match_score >= 60:
            recommendation = "Good Match: Candidate possesses core skills; minor skill gaps can be trained."
        else:
            recommendation = "Low Match: Significant skill gaps or experience shortfall relative to job criteria."

        # 5. Persist to Database
        match_data = {
            "candidate_id": candidate_id,
            "job_id": job.id,
            "resume_id": resume.id,
            "match_score": match_score,
            "skill_score": round(skill_score, 1),
            "semantic_score": round(semantic_sim, 1),
            "experience_score": round(exp_score, 1),
            "matched_skills": matching_skills,
            "missing_skills": missing_skills,
            "experience_match": exp_match,
            "recommendation": recommendation
        }

        match_record = await self.match_repo.create_or_update(db, match_data)

        return {
            "id": match_record.id,
            "candidate_id": candidate_id,
            "job_id": job.id,
            "resume_id": resume.id,
            "match_score": match_score,
            "skill_score": round(skill_score, 1),
            "semantic_score": round(semantic_sim, 1),
            "experience_score": round(exp_score, 1),
            "matched_skills": matching_skills,
            "missing_skills": missing_skills,
            "experience_match": exp_match,
            "recommendation": recommendation
        }

    async def get_candidate_recommendations(
        self,
        db: AsyncSession,
        current_user: User,
        limit: int = 10
    ) -> list[dict[str, Any]]:
        """
        Returns personalized job recommendations for a candidate sorted by match score.
        """
        if current_user.role != UserRole.CANDIDATE.value and current_user.role != "candidate":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only candidates can receive personalized job recommendations."
            )

        # Fetch candidate default resume
        resume = await self.resume_repo.get_default_resume(db, candidate_id=current_user.id)
        if not resume:
            resumes, total = await self.resume_repo.list_by_candidate(db, current_user.id, page=1, size=1)
            if resumes:
                resume = resumes[0]

        if not resume:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please upload a resume first to get AI job recommendations."
            )

        # Fetch active published jobs
        published_jobs, total_jobs = await self.job_repo.list_and_search(
            db=db,
            status="published",
            page=1,
            size=50
        )

        recommendations = []
        for job in published_jobs:
            try:
                res = await self.generate_match_for_candidate_and_job(
                    db=db,
                    candidate_id=current_user.id,
                    job_id=job.id,
                    resume_id=resume.id
                )
                recommendations.append({
                    "job_id": job.id,
                    "title": job.title,
                    "company": job.company.name if job.company else "Unknown Company",
                    "location": job.location,
                    "experience_level": job.experience_level,
                    "work_mode": job.work_mode,
                    "salary_min": job.salary_min,
                    "salary_max": job.salary_max,
                    "match_score": res["match_score"],
                    "matched_skills": res["matched_skills"],
                    "missing_skills": res["missing_skills"],
                    "recommendation": res.get("recommendation", "")
                })
            except Exception as e:
                logger.warning(f"Error calculating match for job {job.id}: {e}")

        # Sort descending by match_score
        recommendations.sort(key=lambda x: x["match_score"], reverse=True)
        return recommendations[:limit]

    async def get_ranked_candidates_for_job(
        self,
        db: AsyncSession,
        job_id: str,
        current_user: User,
        limit: int = 50
    ) -> list[dict[str, Any]]:
        """
        Returns ranked candidate list for a recruiter's job posting.
        """
        job = await self.job_repo.get_by_id(db, job_id=job_id)
        if not job:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job position not found."
            )

        # RBAC Check: Admin or Job Owner Recruiter
        user_role_str = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
        if user_role_str != UserRole.ADMIN.value and job.recruiter_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to view candidate rankings for this job."
            )

        # Retrieve existing match rankings from repository
        rankings = await self.match_repo.rank_candidates(db=db, job_id=job.id, limit=limit)
        return rankings

    async def batch_match_candidates(
        self,
        db: AsyncSession,
        job_id: str,
        current_user: User,
        limit: int = 50
    ) -> dict[str, Any]:
        """
        Batch evaluates all candidates with resumes against a specific job posting.
        Creates or updates match records for each candidate.
        """
        job = await self.job_repo.get_by_id(db, job_id=job_id)
        if not job:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job position not found."
            )

        # RBAC Check
        user_role_str = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
        if user_role_str != UserRole.ADMIN.value and job.recruiter_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to batch match candidates for this job."
            )

        # Get all candidates with resumes
        candidates = await self.match_repo.get_all_candidates_with_resumes(db=db, limit=limit)

        matched_count = 0
        errors = []
        for candidate in candidates:
            try:
                await self.generate_match_for_candidate_and_job(
                    db=db,
                    candidate_id=candidate["candidate_id"],
                    job_id=job_id,
                    resume_id=candidate["resume_id"]
                )
                matched_count += 1
            except Exception as e:
                errors.append({
                    "candidate_id": candidate["candidate_id"],
                    "error": str(e)
                })
                logger.warning(f"Batch match error for candidate {candidate['candidate_id']}: {e}")

        return {
            "job_id": job_id,
            "total_candidates": len(candidates),
            "matched_count": matched_count,
            "error_count": len(errors),
            "errors": errors[:10]  # Cap error details
        }

    async def shortlist_candidate(
        self,
        db: AsyncSession,
        match_id: str,
        shortlisted: bool,
        current_user: User
    ) -> dict[str, Any]:
        """
        Toggles shortlist flag on a candidate match record.
        """
        match = await self.match_repo.get_by_id(db, match_id=match_id)
        if not match:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Match record not found."
            )

        # RBAC Check
        job = await self.job_repo.get_by_id(db, job_id=match.job_id)
        user_role_str = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
        if user_role_str != UserRole.ADMIN.value and (not job or job.recruiter_id != current_user.id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to shortlist candidates for this job."
            )

        updated = await self.match_repo.shortlist_candidate(db, match_id=match_id, shortlisted=shortlisted)
        return {
            "match_id": updated.id,
            "candidate_id": updated.candidate_id,
            "job_id": updated.job_id,
            "is_shortlisted": updated.is_shortlisted
        }

    def _calculate_cosine_similarity(self, text1: str, text2: str) -> float:
        """
        Computes cosine similarity between two text passages using Sentence Transformers
        or TF-IDF fallback.
        """
        if not text1.strip() or not text2.strip():
            return 50.0

        # Option A: Sentence Transformers
        try:
            from sentence_transformers import SentenceTransformer, util
            model = SentenceTransformer("all-MiniLM-L6-v2")
            embeddings = model.encode([text1, text2], convert_to_tensor=True)
            similarity = util.cos_sim(embeddings[0], embeddings[1]).item()
            return max(0.0, min(100.0, round(float(similarity) * 100.0, 1)))
        except Exception:
            pass

        # Option B: scikit-learn TF-IDF + Cosine Similarity
        try:
            from sklearn.feature_extraction.text import TfidfVectorizer
            from sklearn.metrics.pairwise import cosine_similarity
            vectorizer = TfidfVectorizer().fit_transform([text1, text2])
            vectors = vectorizer.toarray()
            sim = cosine_similarity([vectors[0]], [vectors[1]])[0][0]
            return max(0.0, min(100.0, round(float(sim) * 100.0, 1)))
        except Exception:
            pass

        # Option C: Jaccard Word Overlap Fallback
        w1 = set(text1.lower().split())
        w2 = set(text2.lower().split())
        if not w1 or not w2:
            return 50.0
        inter = w1.intersection(w2)
        union = w1.union(w2)
        return round((len(inter) / len(union)) * 100.0, 1)
