"""
Interview Repository

Handles all database operations for Interview, InterviewQuestion, InterviewAnswer, and InterviewEvaluation.
"""

from sqlalchemy import select, func
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.interview import Interview
from app.models.interview_question import InterviewQuestion
from app.models.interview_answer import InterviewAnswer
from app.models.interview_evaluation import InterviewEvaluation


class InterviewRepository:

    async def create(
        self,
        db: AsyncSession,
        interview: Interview,
    ) -> Interview:

        db.add(interview)
        await db.commit()

        # Reload interview with eagerly loaded relationships for safe Pydantic response serialization
        result = await db.execute(
            select(Interview)
            .options(
                selectinload(Interview.job),
                selectinload(Interview.candidate),
                selectinload(Interview.recruiter),
                selectinload(Interview.company),
                selectinload(Interview.questions).selectinload(InterviewQuestion.answer),
                selectinload(Interview.answers),
                selectinload(Interview.evaluation),
                selectinload(Interview.events),
            )
            .where(Interview.id == interview.id)
        )

        return result.scalar_one()

    async def get_by_id(
        self,
        db: AsyncSession,
        interview_id: str,
    ) -> Interview | None:

        result = await db.execute(
            select(Interview)
            .options(
                selectinload(Interview.job),
                selectinload(Interview.candidate),
                selectinload(Interview.recruiter),
                selectinload(Interview.company),
                selectinload(Interview.questions).selectinload(InterviewQuestion.answer),
                selectinload(Interview.answers),
                selectinload(Interview.evaluation),
                selectinload(Interview.events),
            )
            .where(Interview.id == interview_id)
        )

        return result.scalar_one_or_none()

    async def get_all(
        self,
        db: AsyncSession,
        skip: int = 0,
        limit: int = 10,
    ) -> list[Interview]:

        result = await db.execute(
            select(Interview)
            .options(
                selectinload(Interview.job),
                selectinload(Interview.candidate),
                selectinload(Interview.recruiter),
                selectinload(Interview.company),
                selectinload(Interview.questions).selectinload(InterviewQuestion.answer),
                selectinload(Interview.answers),
                selectinload(Interview.evaluation),
                selectinload(Interview.events),
            )
            .offset(skip)
            .limit(limit)
        )

        return result.scalars().all()

    async def get_candidate_interviews(
        self,
        db: AsyncSession,
        candidate_id: str,
    ) -> list[Interview]:

        result = await db.execute(
            select(Interview)
            .options(
                selectinload(Interview.job),
                selectinload(Interview.candidate),
                selectinload(Interview.recruiter),
                selectinload(Interview.company),
                selectinload(Interview.questions).selectinload(InterviewQuestion.answer),
                selectinload(Interview.answers),
                selectinload(Interview.evaluation),
                selectinload(Interview.events),
            )
            .where(Interview.candidate_id == candidate_id)
            .order_by(Interview.created_at.desc())
        )

        return result.scalars().all()

    async def get_recruiter_interviews(
        self,
        db: AsyncSession,
        recruiter_id: str,
    ) -> list[Interview]:
        from sqlalchemy import or_
        from app.models.job import Job

        result = await db.execute(
            select(Interview)
            .join(Job, Interview.job_id == Job.id, isouter=True)
            .options(
                selectinload(Interview.job),
                selectinload(Interview.candidate),
                selectinload(Interview.recruiter),
                selectinload(Interview.company),
                selectinload(Interview.questions).selectinload(InterviewQuestion.answer),
                selectinload(Interview.answers),
                selectinload(Interview.evaluation),
                selectinload(Interview.events),
            )
            .where(
                or_(
                    Interview.recruiter_id == recruiter_id,
                    Job.recruiter_id == recruiter_id
                )
            )
            .order_by(Interview.created_at.desc())
        )

        return result.scalars().all()

    async def get_company_interviews(
        self,
        db: AsyncSession,
        company_id: str,
    ) -> list[Interview]:

        result = await db.execute(
            select(Interview)
            .options(
                selectinload(Interview.job),
                selectinload(Interview.candidate),
                selectinload(Interview.recruiter),
                selectinload(Interview.company),
                selectinload(Interview.questions).selectinload(InterviewQuestion.answer),
                selectinload(Interview.answers),
                selectinload(Interview.evaluation),
                selectinload(Interview.events),
            )
            .where(Interview.company_id == company_id)
        )

        return result.scalars().all()

    async def update(
        self,
        db: AsyncSession,
        interview: Interview,
    ) -> Interview:

        await db.commit()

        # Reload updated interview with all relationships
        result = await db.execute(
            select(Interview)
            .options(
                selectinload(Interview.job),
                selectinload(Interview.candidate),
                selectinload(Interview.recruiter),
                selectinload(Interview.company),
                selectinload(Interview.questions).selectinload(InterviewQuestion.answer),
                selectinload(Interview.answers),
                selectinload(Interview.evaluation),
                selectinload(Interview.events),
            )
            .where(Interview.id == interview.id)
        )

        return result.scalar_one()

    async def add_question(
        self,
        db: AsyncSession,
        question: InterviewQuestion,
    ) -> InterviewQuestion:

        db.add(question)
        await db.commit()
        await db.refresh(question)

        return question

    async def add_answer(
        self,
        db: AsyncSession,
        answer: InterviewAnswer,
    ) -> InterviewAnswer:

        db.add(answer)
        await db.commit()
        await db.refresh(answer)

        return answer

    async def save_evaluation(
        self,
        db: AsyncSession,
        evaluation: InterviewEvaluation,
    ) -> InterviewEvaluation:
        # Check for existing evaluation for this interview_id
        stmt = select(InterviewEvaluation).where(InterviewEvaluation.interview_id == evaluation.interview_id)
        res = await db.execute(stmt)
        existing = res.scalar_one_or_none()

        if existing:
            existing.technical_score = evaluation.technical_score
            existing.communication_score = evaluation.communication_score
            existing.problem_solving_score = evaluation.problem_solving_score
            existing.relevance_score = evaluation.relevance_score
            existing.overall_score = evaluation.overall_score
            existing.tone_sentiment_score = evaluation.tone_sentiment_score
            existing.highlights_json = evaluation.highlights_json
            existing.decision_tree_json = evaluation.decision_tree_json
            existing.fairness_audit_notes = evaluation.fairness_audit_notes
            existing.strengths = evaluation.strengths
            existing.weaknesses = evaluation.weaknesses
            existing.recommendation = evaluation.recommendation
            existing.summary = evaluation.summary
            await db.commit()
            await db.refresh(existing)
            return existing
        else:
            db.add(evaluation)
            await db.commit()
            await db.refresh(evaluation)
            return evaluation

    async def delete(
        self,
        db: AsyncSession,
        interview: Interview,
    ) -> None:

        await db.delete(interview)
        await db.commit()

    async def count(
        self,
        db: AsyncSession,
    ) -> int:

        result = await db.execute(
            select(func.count()).select_from(Interview)
        )

        return result.scalar_one()

    async def search(
        self,
        db: AsyncSession,
        keyword: str,
    ) -> list[Interview]:

        result = await db.execute(
            select(Interview)
            .options(
                selectinload(Interview.job),
                selectinload(Interview.candidate),
                selectinload(Interview.recruiter),
                selectinload(Interview.company),
                selectinload(Interview.questions),
                selectinload(Interview.answers),
                selectinload(Interview.evaluation),
                selectinload(Interview.events),
            )
            .where(
                Interview.interviewer_name.ilike(f"%{keyword}%")
            )
        )

        return result.scalars().all()