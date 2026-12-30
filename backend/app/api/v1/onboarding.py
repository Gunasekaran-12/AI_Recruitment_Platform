"""
Onboarding & Guided Tour API Endpoints

Computes real database-backed progress for each role (candidate, recruiter,
hr_manager, hiring_manager, admin) and persists onboarding preferences
inside UserSettings.onboarding_state.
"""

from typing import Any

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.session import get_db
from app.dependencies.auth import get_current_active_user
from app.models.candidate_profile import CandidateProfile
from app.models.company import Company
from app.models.interview import Interview
from app.models.job import Job
from app.models.job_application import JobApplication
from app.models.resume import Resume
from app.models.user import User
from app.services.settings_service import SettingsService

router = APIRouter(prefix="/onboarding", tags=["Onboarding & Guided Walkthrough"])
settings_service = SettingsService()


class OnboardingPreferenceUpdate(BaseModel):
    prompted: bool | None = None
    choice: str | None = None  # "guided" | "self_served"
    skipped: bool | None = None
    completed: bool | None = None
    current_step: int | None = None
    dismissed_banner: bool | None = None


async def _build_role_steps(db: AsyncSession, user: User) -> list[dict[str, Any]]:
    role = (user.role.value if hasattr(user.role, "value") else str(user.role)).lower()
    uid = str(user.id)

    if role == "candidate":
        prof_res = await db.execute(select(CandidateProfile).where(CandidateProfile.candidate_id == uid))
        profile = prof_res.scalars().first()
        profile_done = bool(profile and ((profile.profile_completeness or 0) >= 40 or (profile.headline and profile.bio)))

        res_count = (await db.execute(select(func.count(Resume.id)).where(Resume.candidate_id == uid, Resume.deleted_at.is_(None)))).scalar_one() or 0
        resume_done = res_count > 0

        app_count = (await db.execute(select(func.count(JobApplication.id)).where(JobApplication.candidate_id == uid, JobApplication.deleted_at.is_(None)))).scalar_one() or 0
        applied_done = app_count > 0

        inv_accepted = (await db.execute(select(func.count(Interview.id)).where(Interview.candidate_id == uid, Interview.interview_status.in_(["SCHEDULED", "IN_PROGRESS", "COMPLETED"])))).scalar_one() or 0
        inv_completed = (await db.execute(select(func.count(Interview.id)).where(Interview.candidate_id == uid, Interview.interview_status == "COMPLETED"))).scalar_one() or 0

        return [
            {
                "key": "complete_profile",
                "title": "Complete your candidate profile",
                "description": "Add your headline, bio, skills, experience years, and preferred roles so recruiters and matching AI understand your strengths.",
                "href": "/profile",
                "target_selector": "[data-tour='profile-section']",
                "cta": "Complete Profile",
                "is_completed": profile_done,
            },
            {
                "key": "upload_resume",
                "title": "Upload your resume (PDF or DOCX)",
                "description": "Upload a PDF or DOCX resume (up to 10MB). Our parser extracts skills, experience, and calculates your ATS readiness score.",
                "href": "/upload",
                "target_selector": "[data-tour='resume-upload']",
                "cta": "Upload Resume",
                "is_completed": resume_done,
            },
            {
                "key": "explore_jobs",
                "title": "Explore open positions",
                "description": "Browse open roles, filter by location or work mode, and review AI skill match scores before applying.",
                "href": "/jobs",
                "target_selector": "[data-tour='jobs-browser']",
                "cta": "Explore Jobs",
                "is_completed": applied_done or resume_done,
            },
            {
                "key": "apply_job",
                "title": "Submit your first job application",
                "description": "Open a role that matches your background, attach your resume, and confirm your application.",
                "href": "/jobs",
                "target_selector": "[data-tour='jobs-browser']",
                "cta": "Apply Now",
                "is_completed": applied_done,
            },
            {
                "key": "track_application",
                "title": "Track your application stages",
                "description": "Monitor transitions in real time: Applied, Under Review, Shortlisted, Interview Invited, Scheduled, Completed, Offered, or Hired.",
                "href": "/candidate/applications",
                "target_selector": "[data-tour='applications-list']",
                "cta": "Track Applications",
                "is_completed": applied_done,
            },
            {
                "key": "respond_invitation",
                "title": "Respond to interview invitations",
                "description": "Review incoming interview invitations, pick a preferred time slot, check monitoring guidelines, and accept to unlock the room.",
                "href": "/candidate/interviews",
                "target_selector": "[data-tour='interviews-portal']",
                "cta": "View Invitations",
                "is_completed": inv_accepted > 0,
            },
            {
                "key": "prepare_interview",
                "title": "Verify camera, mic & proctoring consent",
                "description": "Complete preflight camera and microphone checks, review the transparent monitoring notice, and enter the interview room.",
                "href": "/candidate/interviews",
                "target_selector": "[data-tour='interviews-portal']",
                "cta": "Prepare Room",
                "is_completed": inv_completed > 0,
            },
            {
                "key": "attend_interview",
                "title": "Complete your AI voice interview & check status",
                "description": "Converse naturally with the AI interviewer across structured stages, then view your completion status and submit any monitoring appeals.",
                "href": "/candidate/interviews",
                "target_selector": "[data-tour='interviews-portal']",
                "cta": "Review Status",
                "is_completed": inv_completed > 0,
            },
        ]

    if role == "recruiter":
        comp_count = (await db.execute(select(func.count(Company.id)).where(Company.created_by == uid, Company.deleted_at.is_(None)))).scalar_one() or 0
        job_count = (await db.execute(select(func.count(Job.id)).where(Job.recruiter_id == uid, Job.deleted_at.is_(None)))).scalar_one() or 0
        pub_count = (await db.execute(select(func.count(Job.id)).where(Job.recruiter_id == uid, Job.status == "published", Job.deleted_at.is_(None)))).scalar_one() or 0
        reviewed_count = (await db.execute(select(func.count(JobApplication.id)).where(JobApplication.recruiter_id == uid, JobApplication.status != "APPLIED", JobApplication.deleted_at.is_(None)))).scalar_one() or 0
        inv_count = (await db.execute(select(func.count(Interview.id)).where(Interview.recruiter_id == uid))).scalar_one() or 0
        decided_count = (await db.execute(select(func.count(Interview.id)).where(Interview.recruiter_id == uid, Interview.recommendation.is_not(None)))).scalar_one() or 0

        return [
            {
                "key": "company_profile",
                "title": "Verify company & recruiter profile",
                "description": "Set up or confirm your company details, industry, and location so candidates see verified organization info.",
                "href": "/company/profile",
                "target_selector": "[data-tour='company-profile']",
                "cta": "Company Profile",
                "is_completed": comp_count > 0,
            },
            {
                "key": "create_job",
                "title": "Create & publish a job posting",
                "description": "Define job description, required skills, experience tier, and publish the opening so candidates can discover and apply.",
                "href": "/recruiter/dashboard",
                "target_selector": "[data-tour='recruiter-jobs']",
                "cta": "Create Job",
                "is_completed": job_count > 0 and pub_count > 0,
            },
            {
                "key": "review_applicants",
                "title": "Review resumes & shortlist candidates",
                "description": "Inspect AI match scores, extracted skills, and uploaded resumes in the Candidates directory, then shortlist top fits.",
                "href": "/candidates",
                "target_selector": "[data-tour='candidates-directory']",
                "cta": "Review Candidates",
                "is_completed": reviewed_count > 0,
            },
            {
                "key": "invite_interview",
                "title": "Send formal interview invitations",
                "description": "Invite shortlisted candidates to an AI Video interview round, configure date/time, and track acceptance.",
                "href": "/candidates",
                "target_selector": "[data-tour='candidates-directory']",
                "cta": "Invite Candidate",
                "is_completed": inv_count > 0,
            },
            {
                "key": "monitor_interviews",
                "title": "Monitor interviews & review AI scorecards",
                "description": "Track scheduled interviews, inspect 4-axis AI evaluations, review proctoring appeals, and submit your final hiring decision.",
                "href": "/recruiter/interviews",
                "target_selector": "[data-tour='recruiter-interviews']",
                "cta": "Interview Console",
                "is_completed": decided_count > 0,
            },
        ]

    if role == "hr_manager":
        return [
            {
                "key": "hr_pipeline",
                "title": "Inspect overall hiring pipeline",
                "description": "Monitor requisitions, recruiter velocity, and bottlenecks from your HR Manager Workspace.",
                "href": "/hr/dashboard",
                "target_selector": "[data-tour='hr-workspace']",
                "cta": "HR Workspace",
                "is_completed": False,
            },
            {
                "key": "hr_approvals",
                "title": "Review interview evaluations & approvals",
                "description": "Examine completed AI interview reports, review proctoring appeals, and approve hiring recommendations.",
                "href": "/recruiter/interviews",
                "target_selector": "[data-tour='recruiter-interviews']",
                "cta": "Review Reports",
                "is_completed": False,
            },
            {
                "key": "hr_analytics",
                "title": "Monitor recruitment analytics",
                "description": "Track funnel conversion metrics, offer rates, and hiring timelines across departments.",
                "href": "/analytics",
                "target_selector": "[data-tour='analytics-view']",
                "cta": "Open Analytics",
                "is_completed": False,
            },
        ]

    if role == "hiring_manager":
        return [
            {
                "key": "hm_workspace",
                "title": "View assigned openings & shortlisted talent",
                "description": "Review roles needing technical sign-off and inspect shortlisted candidate profiles and resumes.",
                "href": "/hiring-manager/dashboard",
                "target_selector": "[data-tour='hm-workspace']",
                "cta": "Hiring Workspace",
                "is_completed": False,
            },
            {
                "key": "hm_reports",
                "title": "Evaluate AI interview reports & decide",
                "description": "Inspect transcripts, per-question AI notes, and submit Recommend Next Round, Needs Review, or Final Approval decisions.",
                "href": "/recruiter/interviews",
                "target_selector": "[data-tour='recruiter-interviews']",
                "cta": "Review Interviews",
                "is_completed": False,
            },
        ]

    # Admin
    return [
        {
            "key": "admin_users",
            "title": "Manage users & organizational roles",
            "description": "Provision HR Manager, Hiring Manager, Recruiter, or Admin accounts and moderate active users.",
            "href": "/admin/users",
            "target_selector": "[data-tour='admin-users']",
            "cta": "Manage Users",
            "is_completed": False,
        },
        {
            "key": "admin_audit",
            "title": "Inspect security & audit logs",
            "description": "Review platform-wide authentication, hiring decision, and proctoring audit events.",
            "href": "/admin/audit-logs",
            "target_selector": "[data-tour='admin-audit']",
            "cta": "Audit Logs",
            "is_completed": False,
        },
    ]


@router.get("/status", status_code=status.HTTP_200_OK)
async def get_onboarding_status(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> dict[str, Any]:
    settings_obj = await settings_service.get_or_create_settings(db, str(current_user.id))
    state = dict(settings_obj.onboarding_state or {
        "prompted": False,
        "choice": None,
        "skipped": False,
        "completed": False,
        "current_step": 0,
        "dismissed_banner": False,
    })

    steps = await _build_role_steps(db, current_user)
    completed_count = sum(1 for s in steps if s["is_completed"])
    progress_pct = round((completed_count / len(steps)) * 100) if steps else 100
    next_step = next((s for s in steps if not s["is_completed"]), None)
    all_done = len(steps) > 0 and completed_count == len(steps)

    return {
        "role": (current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)).lower(),
        "prompted": bool(state.get("prompted", False)),
        "choice": state.get("choice"),
        "skipped": bool(state.get("skipped", False)),
        "completed": bool(state.get("completed", False)) or all_done,
        "current_step": int(state.get("current_step", 0)),
        "dismissed_banner": bool(state.get("dismissed_banner", False)),
        "steps": steps,
        "completed_count": completed_count,
        "total_steps": len(steps),
        "progress_pct": progress_pct,
        "next_step": next_step,
    }


@router.put("/status", status_code=status.HTTP_200_OK)
async def update_onboarding_status(
    payload: OnboardingPreferenceUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> dict[str, Any]:
    settings_obj = await settings_service.get_or_create_settings(db, str(current_user.id))
    state = dict(settings_obj.onboarding_state or {
        "prompted": False,
        "choice": None,
        "skipped": False,
        "completed": False,
        "current_step": 0,
        "dismissed_banner": False,
    })
    for k, v in payload.model_dump(exclude_unset=True).items():
        state[k] = v

    settings_obj.onboarding_state = state
    await db.commit()
    await db.refresh(settings_obj)
    return await get_onboarding_status(db=db, current_user=current_user)


@router.post("/restart", status_code=status.HTTP_200_OK)
async def restart_onboarding(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> dict[str, Any]:
    settings_obj = await settings_service.get_or_create_settings(db, str(current_user.id))
    preserved_internal = {
        k: v for k, v in (settings_obj.onboarding_state or {}).items() if str(k).startswith("__")
    }
    settings_obj.onboarding_state = {
        **preserved_internal,
        "prompted": True,
        "choice": "guided",
        "skipped": False,
        "completed": False,
        "current_step": 0,
        "dismissed_banner": False,
    }
    await db.commit()
    await db.refresh(settings_obj)
    return await get_onboarding_status(db=db, current_user=current_user)
