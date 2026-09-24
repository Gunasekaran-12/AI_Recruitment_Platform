"""
Candidate Matching Service

Evaluates a Candidate's parsed Resume profile against a Job description and required skills.
Calculates skill overlap, experience suitability, candidate ranking score, and recommendation summary.
"""

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.repositories.job_repository import JobRepository
from app.repositories.resume_analysis_repository import ResumeAnalysisRepository
from app.repositories.resume_repository import ResumeRepository
from app.schemas.resume_analysis import JobMatchResponse
from app.services.ai_service import AIService


class CandidateMatchingService:
    """
    Business logic layer for Candidate-Job match evaluation and ranking.
    """

    def __init__(
        self,
        job_repo: JobRepository | None = None,
        resume_repo: ResumeRepository | None = None,
        analysis_repo: ResumeAnalysisRepository | None = None,
        ai_service: AIService | None = None
    ):
        self.job_repo = job_repo or JobRepository()
        self.resume_repo = resume_repo or ResumeRepository()
        self.analysis_repo = analysis_repo or ResumeAnalysisRepository()
        self.ai_service = ai_service or AIService()

    async def match_job_with_candidate(
        self,
        db: AsyncSession,
        job_id: str,
        candidate_id: str | None = None,
        resume_id: str | None = None,
        current_user: User | None = None
    ) -> JobMatchResponse:
        """
        Evaluates a candidate's resume against job requirements.
        """
        # 1. Fetch Job
        job = await self.job_repo.get_by_id(db, job_id=job_id)
        if not job:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job position not found."
            )

        # 2. Resolve Target Resume
        target_resume = None
        if resume_id:
            target_resume = await self.resume_repo.get_by_id(db, resume_id=resume_id)
        elif candidate_id:
            target_resume = await self.resume_repo.get_default_resume(db, candidate_id=candidate_id)

        if not target_resume:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Candidate resume not found for matching."
            )

        # 3. Fetch or Perform Resume Analysis
        analysis = await self.analysis_repo.get_by_resume_id(db, resume_id=target_resume.id)
        if not analysis:
            # Execute parsing on the fly
            text = self.ai_service.extract_text_from_file(target_resume.file_path, target_resume.file_type)
            parsed_data = self.ai_service.parse_resume_with_ai(text)
            ats_score = self.ai_service.compute_ats_score(text, parsed_data)
            feedback = self.ai_service.generate_ai_feedback(text, parsed_data)

            analysis_dict = {
                "resume_id": target_resume.id,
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
            analysis = await self.analysis_repo.create(db, analysis_dict)

        # 4. Perform Skill Set & Attribute Overlap Math
        job_skills = set(job.skills or [])
        # Extract skills from job description text if skills list is empty
        if not job_skills and job.description:
            for word in job.description.replace(",", " ").split():
                if len(word) >= 3 and word.isalpha():
                    job_skills.add(word.title())

        candidate_skills = set(analysis.extracted_skills or [])

        # Calculate matching & missing skills
        matching_skills = list(job_skills.intersection(candidate_skills))
        missing_skills = list(job_skills.difference(candidate_skills))

        # Direct skill set overlap score
        if job_skills:
            skill_score = (len(matching_skills) / len(job_skills)) * 100.0
        else:
            skill_score = 75.0

        # Semantic Vector Cosine Similarity (Sentence Transformers / TF-IDF Cosine Similarity)
        candidate_text_for_embedding = f"{target_resume.extracted_text or ''} {' '.join(analysis.extracted_skills or [])} {analysis.ai_summary or ''}"
        job_text_for_embedding = f"{job.title} {job.description or ''} {' '.join(job.skills or [])}"
        
        semantic_similarity_score = self._compute_semantic_similarity(candidate_text_for_embedding, job_text_for_embedding)

        # Blend exact skill match (60%) and semantic vector similarity (40%)
        blended_skill_semantic_score = (0.6 * skill_score) + (0.4 * semantic_similarity_score)

        # Experience match evaluation
        experience_match = True
        exp_score = 100.0
        required_exp_map = {"entry": 0, "mid": 2, "senior": 5, "lead": 8, "executive": 10}
        min_required_exp = required_exp_map.get((job.experience_level or "mid").lower(), 2)

        if analysis.total_experience < min_required_exp:
            experience_match = False
            exp_score = max(40.0, (analysis.total_experience / max(1, min_required_exp)) * 100.0)

        # Overall weighted match score: 70% blended skills & semantic similarity + 30% experience suitability
        overall_match_percentage = round((0.7 * blended_skill_semantic_score) + (0.3 * exp_score), 1)

        # Candidate Ranking Score (out of 100) incorporates ATS quality
        ranking_score = round((0.6 * overall_match_percentage) + (0.4 * analysis.ats_score), 1)

        # Generate recommendation statement
        if overall_match_percentage >= 80:
            recommendation = "Highly Recommended: Candidate meets or exceeds skill and experience requirements."
        elif overall_match_percentage >= 60:
            recommendation = "Good Match: Candidate possesses core skills; minor skill gaps can be trained."
        else:
            recommendation = "Low Match: Significant skill gaps or experience shortfall relative to job criteria."

        return JobMatchResponse(
            job_id=job.id,
            candidate_id=target_resume.candidate_id,
            resume_id=target_resume.id,
            match_percentage=overall_match_percentage,
            matching_skills=matching_skills,
            missing_skills=missing_skills,
            experience_match=experience_match,
            candidate_ranking_score=ranking_score,
            recommendation=recommendation
        )

    def _compute_semantic_similarity(self, text1: str, text2: str) -> float:
        """
        Computes cosine similarity (0-100 scale) between candidate text and job description
        using Sentence Transformers or scikit-learn TF-IDF Vectorizer fallback.
        """
        if not text1.strip() or not text2.strip():
            return 50.0

        # Attempt 1: Sentence Transformers
        try:
            from sentence_transformers import SentenceTransformer, util
            model = SentenceTransformer("all-MiniLM-L6-v2")
            embeddings = model.encode([text1, text2], convert_to_tensor=True)
            similarity = util.cos_sim(embeddings[0], embeddings[1]).item()
            return max(0.0, min(100.0, round(float(similarity) * 100.0, 1)))
        except Exception:
            pass

        # Attempt 2: scikit-learn TF-IDF + Cosine Similarity
        try:
            from sklearn.feature_extraction.text import TfidfVectorizer
            from sklearn.metrics.pairwise import cosine_similarity
            vectorizer = TfidfVectorizer().fit_transform([text1, text2])
            vectors = vectorizer.toarray()
            sim = cosine_similarity([vectors[0]], [vectors[1]])[0][0]
            return max(0.0, min(100.0, round(float(sim) * 100.0, 1)))
        except Exception:
            pass

        # Fallback 3: Word token set intersection similarity
        words1 = set(text1.lower().split())
        words2 = set(text2.lower().split())
        if not words1 or not words2:
            return 50.0
        intersection = words1.intersection(words2)
        union = words1.union(words2)
        jaccard = len(intersection) / len(union) if union else 0.5
        return round(float(jaccard * 100.0), 1)
