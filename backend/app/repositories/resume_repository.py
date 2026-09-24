"""
Resume Repository

Handles database operations for the Resume model using Async SQLAlchemy 2.x.
Provides capabilities to list resumes, handle version increments, and default flags.
"""

from datetime import datetime, timezone

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.resume import Resume


class ResumeRepository:
    """
    Data access layer for Resume management.
    """

    async def get_by_id(
        self,
        db: AsyncSession,
        resume_id: str,
        include_deleted: bool = False
    ) -> Resume | None:
        """
        Retrieves a resume by its UUID primary key.
        """
        query = select(Resume).where(Resume.id == resume_id)
        if not include_deleted:
            query = query.where(Resume.deleted_at.is_(None))
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def create(
        self,
        db: AsyncSession,
        resume_data: dict
    ) -> Resume:
        """
        Persists a new Resume record.
        """
        resume = Resume(**resume_data)
        db.add(resume)
        await db.commit()
        await db.refresh(resume)
        return resume

    async def update(
        self,
        db: AsyncSession,
        resume: Resume,
        update_data: dict
    ) -> Resume:
        """
        Updates fields of an existing Resume instance.
        """
        for key, value in update_data.items():
            if hasattr(resume, key):
                setattr(resume, key, value)

        resume.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.commit()
        await db.refresh(resume)
        return resume

    async def soft_delete(
        self,
        db: AsyncSession,
        resume: Resume
    ) -> Resume:
        """
        Soft deletes the resume by updating the deleted_at timestamp.
        Also unsets is_default if it was set.
        """
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        resume.deleted_at = now
        resume.is_default = False
        await db.commit()
        await db.refresh(resume)
        return resume

    async def unset_default_resumes(
        self,
        db: AsyncSession,
        candidate_id: str
    ) -> None:
        """
        Toggles off the is_default flag for all active resumes of a candidate.
        Ensures a single default resume per candidate constraint.
        """
        stmt = (
            update(Resume)
            .where(Resume.candidate_id == candidate_id, Resume.deleted_at.is_(None))
            .values(is_default=False)
        )
        await db.execute(stmt)
        await db.commit()

    async def get_default_resume(
        self,
        db: AsyncSession,
        candidate_id: str
    ) -> Resume | None:
        """
        Retrieves the default active resume of a candidate.
        """
        query = select(Resume).where(
            Resume.candidate_id == candidate_id,
            Resume.is_default == True,
            Resume.deleted_at.is_(None)
        )
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def get_next_version(
        self,
        db: AsyncSession,
        candidate_id: str,
        original_file_name: str
    ) -> int:
        """
        Determines the next version number for a file matching original name.
        """
        query = select(func.max(Resume.resume_version)).where(
            Resume.candidate_id == candidate_id,
            Resume.original_file_name == original_file_name,
            Resume.deleted_at.is_(None)
        )
        result = await db.execute(query)
        max_version = result.scalar()
        return (max_version or 0) + 1

    async def list_by_candidate(
        self,
        db: AsyncSession,
        candidate_id: str,
        page: int = 1,
        size: int = 10
    ) -> tuple[list[Resume], int]:
        """
        Lists candidate resumes with pagination.
        """
        query = select(Resume).where(
            Resume.candidate_id == candidate_id,
            Resume.deleted_at.is_(None)
        )
        count_query = select(func.count(Resume.id)).where(
            Resume.candidate_id == candidate_id,
            Resume.deleted_at.is_(None)
        )

        # Count
        total_result = await db.execute(count_query)
        total_count = total_result.scalar_one() or 0

        # Sort and Page
        query = query.order_by(Resume.is_default.desc(), Resume.uploaded_at.desc())
        offset = (page - 1) * size
        query = query.offset(offset).limit(size)

        result = await db.execute(query)
        resumes = list(result.scalars().all())

        return resumes, total_count
