"""
Resume Analysis Repository

Handles database operations for the ResumeAnalysis entity using Async SQLAlchemy 2.x.
"""

from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.resume_analysis import ResumeAnalysis


class ResumeAnalysisRepository:
    """
    Data access layer for ResumeAnalysis operations.
    """

    async def get_by_id(
        self,
        db: AsyncSession,
        analysis_id: str
    ) -> ResumeAnalysis | None:
        """
        Retrieves a resume analysis record by UUID.
        """
        query = select(ResumeAnalysis).where(ResumeAnalysis.id == analysis_id)
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def get_by_resume_id(
        self,
        db: AsyncSession,
        resume_id: str
    ) -> ResumeAnalysis | None:
        """
        Retrieves resume analysis associated with a specific resume_id.
        """
        query = select(ResumeAnalysis).where(ResumeAnalysis.resume_id == resume_id)
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def create(
        self,
        db: AsyncSession,
        analysis_data: dict
    ) -> ResumeAnalysis:
        """
        Persists a new ResumeAnalysis record.
        """
        analysis = ResumeAnalysis(**analysis_data)
        db.add(analysis)
        await db.commit()
        await db.refresh(analysis)
        return analysis

    async def update(
        self,
        db: AsyncSession,
        analysis: ResumeAnalysis,
        update_data: dict
    ) -> ResumeAnalysis:
        """
        Updates an existing ResumeAnalysis instance.
        """
        for key, value in update_data.items():
            if hasattr(analysis, key):
                setattr(analysis, key, value)

        analysis.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.commit()
        await db.refresh(analysis)
        return analysis

    async def delete(
        self,
        db: AsyncSession,
        analysis: ResumeAnalysis
    ) -> None:
        """
        Deletes a ResumeAnalysis record.
        """
        await db.delete(analysis)
        await db.commit()
