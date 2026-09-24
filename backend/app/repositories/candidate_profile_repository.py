"""
Candidate Profile Repository

Handles database persistence and async queries for CandidateProfile entity.
Provides CRUD operations and filtered candidate search capabilities.
"""

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.candidate_profile import CandidateProfile
from app.models.user import User


class CandidateProfileRepository:
    """
    Data access layer for CandidateProfile operations.
    """

    async def get_by_id(
        self,
        db: AsyncSession,
        profile_id: str
    ) -> CandidateProfile | None:
        """
        Retrieves a candidate profile by UUID.
        """
        query = select(CandidateProfile).where(CandidateProfile.id == profile_id)
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def get_by_candidate_id(
        self,
        db: AsyncSession,
        candidate_id: str
    ) -> CandidateProfile | None:
        """
        Retrieves profile by candidate user ID (one-to-one).
        """
        query = select(CandidateProfile).where(
            CandidateProfile.candidate_id == candidate_id
        )
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def create(
        self,
        db: AsyncSession,
        profile_data: dict[str, Any]
    ) -> CandidateProfile:
        """
        Creates a new CandidateProfile record.
        """
        profile = CandidateProfile(**profile_data)
        db.add(profile)
        await db.commit()
        await db.refresh(profile)
        return profile

    async def update(
        self,
        db: AsyncSession,
        profile: CandidateProfile,
        update_data: dict[str, Any]
    ) -> CandidateProfile:
        """
        Updates an existing CandidateProfile instance.
        """
        for key, value in update_data.items():
            if hasattr(profile, key) and value is not None:
                setattr(profile, key, value)

        profile.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.commit()
        await db.refresh(profile)
        return profile

    async def delete(
        self,
        db: AsyncSession,
        profile: CandidateProfile
    ) -> bool:
        """
        Hard deletes a CandidateProfile record.
        """
        await db.delete(profile)
        await db.commit()
        return True

    async def search_candidates(
        self,
        db: AsyncSession,
        roles: list[str] | None = None,
        locations: list[str] | None = None,
        work_mode: str | None = None,
        min_experience: float | None = None,
        max_experience: float | None = None,
        availability_status: str | None = None,
        page: int = 1,
        size: int = 20
    ) -> tuple[list[CandidateProfile], int]:
        """
        Searches candidate profiles with optional filters.
        Returns a tuple of (profiles, total_count).
        """
        conditions = []

        if work_mode:
            conditions.append(CandidateProfile.preferred_work_mode == work_mode)

        if min_experience is not None:
            conditions.append(CandidateProfile.total_experience_years >= min_experience)

        if max_experience is not None:
            conditions.append(CandidateProfile.total_experience_years <= max_experience)

        if availability_status:
            conditions.append(CandidateProfile.availability_status == availability_status)

        # JSON array search for roles (MySQL JSON_CONTAINS)
        if roles:
            role_conditions = []
            for role in roles:
                role_conditions.append(
                    func.json_contains(
                        CandidateProfile.preferred_roles,
                        func.json_quote(role)
                    )
                )
            if role_conditions:
                conditions.append(or_(*role_conditions))

        # JSON array search for locations
        if locations:
            loc_conditions = []
            for loc in locations:
                loc_conditions.append(
                    func.json_contains(
                        CandidateProfile.preferred_locations,
                        func.json_quote(loc)
                    )
                )
            if loc_conditions:
                conditions.append(or_(*loc_conditions))

        # Count query
        count_query = select(func.count(CandidateProfile.id))
        if conditions:
            count_query = count_query.where(and_(*conditions))
        count_result = await db.execute(count_query)
        total = count_result.scalar() or 0

        # Data query with pagination
        data_query = (
            select(CandidateProfile)
            .order_by(CandidateProfile.profile_completeness.desc())
        )
        if conditions:
            data_query = data_query.where(and_(*conditions))

        offset = (page - 1) * size
        data_query = data_query.offset(offset).limit(size)

        result = await db.execute(data_query)
        profiles = list(result.scalars().all())

        return profiles, total
