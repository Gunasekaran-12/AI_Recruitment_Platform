"""
Audit Log Pydantic Schemas
"""

from datetime import datetime
from pydantic import BaseModel, ConfigDict


class AuditLogCreate(BaseModel):
    user_id: str | None = None
    user_email: str | None = None
    action: str
    resource: str
    details: str | None = None
    ip_address: str | None = None
    status: str = "SUCCESS"


class AuditLogResponse(BaseModel):
    id: str
    user_id: str | None = None
    user_email: str | None = None
    action: str
    resource: str
    details: str | None = None
    ip_address: str | None = None
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PaginatedAuditLogResponse(BaseModel):
    items: list[AuditLogResponse]
    total: int
    page: int
    size: int
    pages: int
