from fastapi import APIRouter

from app.api.v1.ai import router as ai_router
from app.api.v1.analytics import router as analytics_router
from app.api.v1.auth import router as auth_router
from app.api.v1.candidate_profiles import router as candidate_profiles_router
from app.api.v1.company import router as company_router
from app.api.v1.job import router as job_router
from app.api.v1.job_application import router as job_application_router
from app.api.v1.resume import router as resume_router
from app.api.v1.users import router as users_router
from app.api.v1.interview import router as interview_router
from app.api.v1.settings import router as settings_router
from app.api.v1.audit_logs import router as audit_logs_router

from app.api.v1.notification import router as notification_router
from app.api.v1.health_deep import router as health_deep_router
from app.api.v1.onboarding import router as onboarding_router

v1_router = APIRouter()

v1_router.include_router(health_deep_router)
v1_router.include_router(auth_router)
v1_router.include_router(users_router)
v1_router.include_router(company_router)
v1_router.include_router(job_router)
v1_router.include_router(job_application_router)
v1_router.include_router(resume_router)
v1_router.include_router(ai_router)
v1_router.include_router(interview_router)
v1_router.include_router(candidate_profiles_router)
v1_router.include_router(analytics_router)
v1_router.include_router(settings_router)
v1_router.include_router(audit_logs_router)
v1_router.include_router(notification_router)
v1_router.include_router(onboarding_router)



@v1_router.get("/health")   
async def health_check():
    return {
        "status": "healthy",
        "message": "AI Recruitment Platform API is running"
    }