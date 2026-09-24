"""
AuditLog Service
"""

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit_log import AuditLog
from app.repositories.audit_log_repository import AuditLogRepository
from app.schemas.audit_log import AuditLogCreate


class AuditLogService:

    def __init__(self):
        self.repo = AuditLogRepository()

    async def log_event(
        self,
        db: AsyncSession,
        action: str,
        resource: str,
        user_id: str | None = None,
        user_email: str | None = None,
        details: str | None = None,
        ip_address: str | None = None,
        status: str = "SUCCESS",
    ) -> AuditLog:
        log_data = AuditLogCreate(
            user_id=user_id,
            user_email=user_email,
            action=action,
            resource=resource,
            details=details,
            ip_address=ip_address,
            status=status,
        )
        return await self.repo.create(db, log_data)

    async def list_logs(
        self,
        db: AsyncSession,
        page: int = 1,
        size: int = 10,
        search: str | None = None,
        action: str | None = None,
        resource: str | None = None,
    ) -> tuple[list[AuditLog], int]:
        return await self.repo.list_and_search(db, page, size, search, action, resource)
