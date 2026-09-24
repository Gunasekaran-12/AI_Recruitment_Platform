"""
Audit Logs API Router
"""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.session import get_db
from app.dependencies.auth import require_admin
from app.models.user import User
from app.schemas.audit_log import PaginatedAuditLogResponse
from app.services.audit_log_service import AuditLogService

router = APIRouter(prefix="/audit-logs", tags=["Audit Logs"])
audit_log_service = AuditLogService()


@router.get(
    "",
    response_model=PaginatedAuditLogResponse,
    summary="List Platform Audit Logs (Admin Only)",
    description="Returns paginated system audit logs. Requires Admin role."
)
@router.get(
    "/",
    response_model=PaginatedAuditLogResponse,
    include_in_schema=False
)
async def list_audit_logs(
    page: int = Query(default=1, ge=1, description="Page number"),
    size: int = Query(default=10, ge=1, le=100, description="Items per page"),
    search: str | None = Query(default=None, description="Search term across user email, action, resource, details"),
    action: str | None = Query(default=None, description="Filter by action name"),
    resource: str | None = Query(default=None, description="Filter by resource name"),
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(require_admin)
) -> PaginatedAuditLogResponse:
    logs, total = await audit_log_service.list_logs(
        db, page=page, size=size, search=search, action=action, resource=resource
    )
    pages = (total + size - 1) // size if total > 0 else 1
    return PaginatedAuditLogResponse(
        items=logs,
        total=total,
        page=page,
        size=size,
        pages=pages
    )
