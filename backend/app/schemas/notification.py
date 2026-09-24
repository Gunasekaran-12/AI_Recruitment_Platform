"""
Notification Pydantic Schemas
"""

from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class NotificationCreate(BaseModel):
    user_id: str
    title: str = Field(..., max_length=255)
    message: str
    type: str = Field(default="GENERAL")
    link: str | None = None


class NotificationResponse(BaseModel):
    id: str
    user_id: str
    title: str
    message: str
    type: str
    is_read: bool
    link: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PaginatedNotificationResponse(BaseModel):
    items: list[NotificationResponse]
    total: int
    page: int
    size: int
    unread_count: int
