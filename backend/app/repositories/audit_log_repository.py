"""
AuditLog Repository
"""

from sqlalchemy import select, func, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit_log import AuditLog
from app.schemas.audit_log import AuditLogCreate


class AuditLogRepository:

    async def create(self, db: AsyncSession, log_data: AuditLogCreate) -> AuditLog:
        log = AuditLog(**log_data.model_dump())
        db.add(log)
        await db.commit()
        await db.refresh(log)
        return log

    async def list_and_search(
        self,
        db: AsyncSession,
        page: int = 1,
        size: int = 10,
        search: str | None = None,
        action: str | None = None,
        resource: str | None = None,
    ) -> tuple[list[AuditLog], int]:
        query = select(AuditLog)
        count_query = select(func.count(AuditLog.id))

        filters = []
        if search:
            pattern = f"%{search.strip()}%"
            filters.append(
                or_(
                    AuditLog.user_email.ilike(pattern),
                    AuditLog.action.ilike(pattern),
                    AuditLog.resource.ilike(pattern),
                    AuditLog.details.ilike(pattern),
                )
            )
        if action:
            filters.append(AuditLog.action == action)
        if resource:
            filters.append(AuditLog.resource == resource)

        if filters:
            for f in filters:
                query = query.where(f)
                count_query = count_query.where(f)

        total_res = await db.execute(count_query)
        total = total_res.scalar_one() or 0

        query = query.order_by(AuditLog.created_at.desc())
        offset = (page - 1) * size
        query = query.offset(offset).limit(size)

        res = await db.execute(query)
        logs = list(res.scalars().all())

        return logs, total
