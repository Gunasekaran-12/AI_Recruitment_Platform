"""
User Settings Pydantic Schemas
"""

from datetime import datetime
from typing import Any
from pydantic import BaseModel, ConfigDict, Field


class NotificationsSchema(BaseModel):
    push: bool = True
    email: bool = True
    interview: bool = True
    application: bool = True
    recruiter: bool = True
    weeklyReport: bool = False
    jobRec: bool = True
    marketing: bool = False


class AppearanceSchema(BaseModel):
    theme: str = "system"
    accentColor: str = "#7c3aed"
    compactMode: bool = False
    fontSize: str = "md"


class LanguageRegionSchema(BaseModel):
    language: str = "en"
    country: str = "US"
    timezone: str = "America/Los_Angeles"
    currency: str = "USD"
    dateFormat: str = "MM/DD/YYYY"
    timeFormat: str = "12h"


class PrivacySchema(BaseModel):
    publicProfile: bool = True
    resumeVisibility: str = "recruiters"
    contactVisibility: str = "recruiters"
    recruiterVisibility: bool = True
    searchEngineVisibility: bool = False


class UserSettingsResponse(BaseModel):
    id: str
    user_id: str
    notifications: dict[str, Any] | None = None
    appearance: dict[str, Any] | None = None
    language_region: dict[str, Any] | None = None
    privacy: dict[str, Any] | None = None
    connected_accounts: list[dict[str, Any]] | None = None
    recovery_email: str | None = None
    recovery_phone: str | None = None
    two_factor_enabled: bool = False
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class UserSettingsUpdate(BaseModel):
    notifications: dict[str, Any] | None = None
    appearance: dict[str, Any] | None = None
    language_region: dict[str, Any] | None = None
    privacy: dict[str, Any] | None = None
    connected_accounts: list[dict[str, Any]] | None = None
    recovery_email: str | None = None
    recovery_phone: str | None = None
    two_factor_enabled: bool | None = None


class LoginHistoryItem(BaseModel):
    id: str
    device: str
    location: str
    ip_address: str
    status: str
    date: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ActiveSessionItem(BaseModel):
    id: str
    device: str
    location: str
    ip_address: str
    time: str
    current: bool
