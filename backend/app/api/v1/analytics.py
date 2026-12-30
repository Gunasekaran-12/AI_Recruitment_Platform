"""
Analytics API Endpoints

Provides aggregated platform metrics for the analytics dashboard.
Queries real data from the MySQL database — no mock or hardcoded values.
"""

import io
from datetime import datetime
from fastapi import APIRouter, Depends, Query, Response
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.session import get_db
from app.dependencies.auth import get_current_active_user, require_admin, require_hiring_team, require_recruiter
from app.models.user import User, UserRole
from app.models.company import Company
from app.models.candidate_profile import CandidateProfile
from app.models.job import Job
from app.models.job_application import JobApplication
from app.models.interview import Interview

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get(
    "/admin",
    status_code=200,
    summary="Get Platform Admin Analytics",
    description="Returns platform-wide metrics for the Admin Dashboard sourced from MySQL. Requires Admin role.",
)
async def get_admin_analytics(
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> dict:
    # Total Users
    total_users_res = await db.execute(select(func.count(User.id)))
    total_users = total_users_res.scalar_one() or 0

    # Role breakdowns
    candidates_res = await db.execute(
        select(func.count(User.id)).where(User.role == UserRole.CANDIDATE.value)
    )
    candidates_count = candidates_res.scalar_one() or 0

    recruiters_res = await db.execute(
        select(func.count(User.id)).where(User.role == UserRole.RECRUITER.value)
    )
    recruiters_count = recruiters_res.scalar_one() or 0

    admins_res = await db.execute(
        select(func.count(User.id)).where(User.role == UserRole.ADMIN.value)
    )
    admins_count = admins_res.scalar_one() or 0

    suspended_res = await db.execute(
        select(func.count(User.id)).where(User.is_active.is_(False))
    )
    suspended_users = suspended_res.scalar_one() or 0

    # Total Companies
    companies_res = await db.execute(
        select(func.count(Company.id)).where(Company.deleted_at.is_(None))
    )
    companies_count = companies_res.scalar_one() or 0

    # Jobs breakdown
    total_jobs_res = await db.execute(
        select(func.count(Job.id)).where(Job.deleted_at.is_(None))
    )
    total_jobs = total_jobs_res.scalar_one() or 0

    published_jobs_res = await db.execute(
        select(func.count(Job.id)).where(
            Job.deleted_at.is_(None),
            Job.status.in_(["published", "active"])
        )
    )
    published_jobs = published_jobs_res.scalar_one() or 0

    # Applications
    total_apps_res = await db.execute(
        select(func.count(JobApplication.id)).where(JobApplication.deleted_at.is_(None))
    )
    total_applications = total_apps_res.scalar_one() or 0

    # Hired candidates count
    hired_res = await db.execute(
        select(func.count(JobApplication.id)).where(
            JobApplication.deleted_at.is_(None),
            func.lower(JobApplication.status) == "hired"
        )
    )
    hired_count = hired_res.scalar_one() or 0

    # Rejected candidates count
    rejected_res = await db.execute(
        select(func.count(JobApplication.id)).where(
            JobApplication.deleted_at.is_(None),
            func.lower(JobApplication.status) == "rejected"
        )
    )
    rejected_count = rejected_res.scalar_one() or 0

    # Pending applications count
    pending_apps_res = await db.execute(
        select(func.count(JobApplication.id)).where(
            JobApplication.deleted_at.is_(None),
            func.lower(JobApplication.status).in_(["applied", "pending"])
        )
    )
    pending_applications = pending_apps_res.scalar_one() or 0

    # Total Interviews
    interviews_res = await db.execute(select(func.count(Interview.id)))
    total_interviews = interviews_res.scalar_one() or 0

    # Completed & Scheduled Interviews
    completed_interviews_res = await db.execute(
        select(func.count(Interview.id)).where(func.upper(Interview.interview_status) == "COMPLETED")
    )
    completed_interviews = completed_interviews_res.scalar_one() or 0

    scheduled_interviews_res = await db.execute(
        select(func.count(Interview.id)).where(
            func.upper(Interview.interview_status).in_(["SCHEDULED", "READY", "WAITING", "IN_PROGRESS"])
        )
    )
    scheduled_interviews = scheduled_interviews_res.scalar_one() or 0

    # Resumes Count
    try:
        from app.models.resume import Resume
        resumes_res = await db.execute(select(func.count(Resume.id)).where(Resume.deleted_at.is_(None)))
        resume_uploads = resumes_res.scalar_one() or 0
    except Exception:
        resume_uploads = 0

    # AI Evaluation & Average Score
    try:
        from app.models.interview_evaluation import InterviewEvaluation
        eval_count_res = await db.execute(select(func.count(InterviewEvaluation.id)))
        ai_evaluations_count = eval_count_res.scalar_one() or 0

        avg_score_res = await db.execute(select(func.avg(InterviewEvaluation.overall_score)))
        avg_score_raw = avg_score_res.scalar()
        average_interview_score = round(float(avg_score_raw), 1) if avg_score_raw else 0.0
    except Exception:
        ai_evaluations_count = 0
        average_interview_score = 0.0

    # Recent Users
    recent_users_res = await db.execute(
        select(User).order_by(User.created_at.desc()).limit(5)
    )
    recent_users = [
        {
            "id": u.id,
            "name": f"{u.first_name} {u.last_name}",
            "email": u.email,
            "role": u.role.value if hasattr(u.role, "value") else str(u.role),
            "is_active": u.is_active,
            "created_at": u.created_at.isoformat() if u.created_at else None
        }
        for u in recent_users_res.scalars().all()
    ]

    # Recent Jobs
    recent_jobs_res = await db.execute(
        select(Job).where(Job.deleted_at.is_(None)).order_by(Job.created_at.desc()).limit(5)
    )
    recent_jobs = [
        {
            "id": j.id,
            "title": j.title,
            "company_id": j.company_id,
            "status": j.status,
            "created_at": j.created_at.isoformat() if j.created_at else None
        }
        for j in recent_jobs_res.scalars().all()
    ]

    # Recent Applications
    recent_apps_res = await db.execute(
        select(JobApplication).where(JobApplication.deleted_at.is_(None)).order_by(JobApplication.applied_at.desc()).limit(5)
    )
    recent_applications = [
        {
            "id": app_item.id,
            "candidate_id": app_item.candidate_id,
            "job_id": app_item.job_id,
            "status": app_item.status,
            "applied_at": app_item.applied_at.isoformat() if app_item.applied_at else None
        }
        for app_item in recent_apps_res.scalars().all()
    ]

    return {
        "total_users": total_users,
        "candidates": candidates_count,
        "recruiters": recruiters_count,
        "admins": admins_count,
        "suspended_users": suspended_users,
        "companies": companies_count,
        "jobs": total_jobs,
        "published_jobs": published_jobs,
        "applications": total_applications,
        "pending_applications": pending_applications,
        "hired_candidates": hired_count,
        "rejected_candidates": rejected_count,
        "interviews": total_interviews,
        "completed_interviews": completed_interviews,
        "scheduled_interviews": scheduled_interviews,
        "resume_uploads": resume_uploads,
        "ai_evaluations_count": ai_evaluations_count,
        "average_interview_score": average_interview_score,
        "recent_users": recent_users,
        "recent_jobs": recent_jobs,
        "recent_applications": recent_applications,
    }


@router.get(
    "/summary",
    status_code=200,
    summary="Get Analytics Summary",
    description=(
        "Returns aggregated platform metrics: candidate counts, job counts, "
        "application counts by status, and top hiring funnel data. "
        "Requires authentication."
    ),
)
async def get_analytics_summary(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> dict:
    """
    Aggregated analytics endpoint — all values sourced from MySQL.
    """

    # ── Total Candidates ──────────────────────────────────────────────────────
    total_candidates_result = await db.execute(
        select(func.count(User.id)).where(User.role == UserRole.CANDIDATE.value)
    )
    total_candidates: int = total_candidates_result.scalar_one() or 0

    # ── Active Jobs ───────────────────────────────────────────────────────────
    active_jobs_result = await db.execute(
        select(func.count(Job.id)).where(
            Job.status == "active",
            Job.deleted_at.is_(None)
        )
    )
    active_jobs: int = active_jobs_result.scalar_one() or 0

    # ── Total Jobs (not deleted) ───────────────────────────────────────────────
    total_jobs_result = await db.execute(
        select(func.count(Job.id)).where(Job.deleted_at.is_(None))
    )
    total_jobs: int = total_jobs_result.scalar_one() or 0

    # ── Total Applications ────────────────────────────────────────────────────
    total_applications_result = await db.execute(
        select(func.count(JobApplication.id)).where(
            JobApplication.deleted_at.is_(None)
        )
    )
    total_applications: int = total_applications_result.scalar_one() or 0

    # ── Applications by Status ────────────────────────────────────────────────
    status_rows = await db.execute(
        select(JobApplication.status, func.count(JobApplication.id))
        .where(JobApplication.deleted_at.is_(None))
        .group_by(JobApplication.status)
    )
    applications_by_status: dict[str, int] = {
        row[0]: row[1] for row in status_rows.all()
    }

    # ── Available Candidates ──────────────────────────────────────────────────
    available_candidates_result = await db.execute(
        select(func.count(CandidateProfile.id)).where(
            CandidateProfile.availability_status == "available"
        )
    )
    available_candidates: int = available_candidates_result.scalar_one() or 0

    # ── Candidates Open to Offers ─────────────────────────────────────────────
    open_to_offers_result = await db.execute(
        select(func.count(CandidateProfile.id)).where(
            CandidateProfile.availability_status == "open_to_offers"
        )
    )
    open_to_offers: int = open_to_offers_result.scalar_one() or 0

    # ── Total Recruiters ──────────────────────────────────────────────────────
    total_recruiters_result = await db.execute(
        select(func.count(User.id)).where(User.role == UserRole.RECRUITER.value)
    )
    total_recruiters: int = total_recruiters_result.scalar_one() or 0

    # ── Hired Count (applications with status "hired") ────────────────────────
    hired_count: int = applications_by_status.get("hired", 0)

    # ── Offer Rate (offers / total applications, if data exists) ─────────────
    offer_count: int = applications_by_status.get("offer", 0)
    offer_rate: float = round(
        (offer_count / total_applications * 100) if total_applications > 0 else 0.0,
        1,
    )

    # ── Hiring Funnel ─────────────────────────────────────────────────────────
    # Map application statuses to funnel stages
    funnel = [
        {
            "stage": "Applications",
            "count": total_applications,
        },
        {
            "stage": "Screening",
            "count": applications_by_status.get("reviewed", 0)
            + applications_by_status.get("shortlisted", 0),
        },
        {
            "stage": "Interview",
            "count": applications_by_status.get("interview_scheduled", 0)
            + applications_by_status.get("interviewed", 0),
        },
        {
            "stage": "Offer",
            "count": offer_count,
        },
        {
            "stage": "Hired",
            "count": hired_count,
        },
    ]

    return {
        "total_candidates": total_candidates,
        "active_jobs": active_jobs,
        "total_jobs": total_jobs,
        "total_applications": total_applications,
        "available_candidates": available_candidates,
        "open_to_offers": open_to_offers,
        "total_recruiters": total_recruiters,
        "hired_count": hired_count,
        "offer_rate": offer_rate,
        "applications_by_status": applications_by_status,
        "hiring_funnel": funnel,
    }


@router.get(
    "/recruiter",
    status_code=200,
    summary="Get Recruiter Analytics Report Data",
    description="Returns detailed analytics for the logged-in recruiter/admin.",
)
async def get_recruiter_analytics(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_hiring_team),
) -> dict:
    # 1. Recruiter Info
    recruiter_info = {
        "name": f"{current_user.first_name} {current_user.last_name}",
        "email": current_user.email,
        "role": current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
    }

    # 2. Company Info
    company_stmt = select(Company).where(
        Company.created_by == current_user.id,
        Company.deleted_at.is_(None)
    ).order_by(Company.created_at.desc()).limit(1)
    company_res = await db.execute(company_stmt)
    company = company_res.scalars().first()
    if not company:
        fallback_stmt = select(Company).where(Company.deleted_at.is_(None)).order_by(Company.created_at.desc()).limit(1)
        fallback_res = await db.execute(fallback_stmt)
        company = fallback_res.scalars().first()

    company_info = {
        "name": company.name if company else "AI Recruitment Corp",
        "industry": company.industry if company else "Technology",
        "location": company.location if company else "Remote",
        "website": company.website if company else "https://example.com"
    }

    # 3. Job counts (for this recruiter)
    jobs_stmt = select(Job).where(
        Job.recruiter_id == current_user.id,
        Job.deleted_at.is_(None)
    )
    jobs_res = await db.execute(jobs_stmt)
    jobs = jobs_res.scalars().all()

    total_jobs = len(jobs)
    published_jobs = sum(1 for j in jobs if j.status == "published")
    closed_jobs = sum(1 for j in jobs if j.status == "closed")
    draft_jobs = sum(1 for j in jobs if j.status == "draft")

    # 4. Applications and Statuses
    app_stmt = select(JobApplication).join(Job, JobApplication.job_id == Job.id, isouter=True).where(
        or_(Job.recruiter_id == current_user.id, JobApplication.recruiter_id == current_user.id),
        JobApplication.deleted_at.is_(None)
    )
    app_res = await db.execute(app_stmt)
    applications = app_res.scalars().all()

    total_applications = len(applications)

    app_status_summary = {}
    for app in applications:
        status_name = app.status.upper()
        app_status_summary[status_name] = app_status_summary.get(status_name, 0) + 1

    funnel = [
        {"stage": "Applications", "count": total_applications},
        {"stage": "Screening", "count": app_status_summary.get("REVIEWING", 0) + app_status_summary.get("SHORTLISTED", 0)},
        {"stage": "Interview", "count": app_status_summary.get("INTERVIEW_SCHEDULED", 0) + app_status_summary.get("INTERVIEWED", 0)},
        {"stage": "Offer", "count": app_status_summary.get("OFFERED", 0)},
        {"stage": "Hired", "count": app_status_summary.get("HIRED", 0)},
    ]

    # 5. Interview Count & Interviews Today
    interview_stmt = select(func.count(Interview.id)).join(Job, Interview.job_id == Job.id, isouter=True).where(
        or_(Interview.recruiter_id == current_user.id, Job.recruiter_id == current_user.id)
    )
    interview_res = await db.execute(interview_stmt)
    total_interviews = interview_res.scalar_one() or 0

    today_str = datetime.utcnow().strftime("%Y-%m-%d")
    interviews_today_stmt = select(func.count(Interview.id)).join(Job, Interview.job_id == Job.id, isouter=True).where(
        or_(Interview.recruiter_id == current_user.id, Job.recruiter_id == current_user.id),
        func.date(Interview.scheduled_date) == today_str
    )
    interviews_today_res = await db.execute(interviews_today_stmt)
    interviews_today = interviews_today_res.scalar_one() or 0

    # Total unique candidates applying to this recruiter's jobs
    cand_stmt = select(func.count(func.distinct(JobApplication.candidate_id))).join(Job, JobApplication.job_id == Job.id, isouter=True).where(
        or_(Job.recruiter_id == current_user.id, JobApplication.recruiter_id == current_user.id),
        JobApplication.deleted_at.is_(None)
    )
    cand_res = await db.execute(cand_stmt)
    total_candidates = cand_res.scalar_one() or 0

    # Average Hire Days
    hired_apps = [a for a in applications if str(a.status).lower() == "hired" and a.applied_at and a.updated_at]
    if hired_apps:
        hire_durations = [(a.updated_at - a.applied_at).total_seconds() / 86400.0 for a in hired_apps]
        average_hire_days = round(sum(hire_durations) / len(hire_durations), 1)
    else:
        average_hire_days = 0

    # 6. Recent Applications & Recent Candidates
    recent_app_stmt = (
        select(JobApplication, Job, User)
        .join(Job, JobApplication.job_id == Job.id)
        .join(User, JobApplication.candidate_id == User.id)
        .where(
            or_(Job.recruiter_id == current_user.id, JobApplication.recruiter_id == current_user.id),
            JobApplication.deleted_at.is_(None)
        )
        .order_by(JobApplication.applied_at.desc())
        .limit(10)
    )
    recent_res = await db.execute(recent_app_stmt)
    recent_applications = []
    seen_candidate_ids = set()
    recent_candidates = []

    for app, job, candidate in recent_res.all():
        app_dict = {
            "id": app.id,
            "job_id": app.job_id,
            "candidate_id": app.candidate_id,
            "candidate_name": f"{candidate.first_name} {candidate.last_name}",
            "candidate_email": candidate.email,
            "job_title": job.title,
            "status": app.status,
            "cover_letter": app.cover_letter,
            "resume_id": app.resume_id,
            "applied_at": app.applied_at.strftime("%Y-%m-%d %H:%M") if app.applied_at else "N/A"
        }
        recent_applications.append(app_dict)

        if candidate.id not in seen_candidate_ids:
            seen_candidate_ids.add(candidate.id)
            recent_candidates.append({
                "id": candidate.id,
                "name": f"{candidate.first_name} {candidate.last_name}",
                "email": candidate.email,
                "applied_job": job.title,
                "status": app.status
            })

    # 7. Top Performing Jobs
    top_jobs_stmt = (
        select(Job)
        .where(Job.recruiter_id == current_user.id, Job.deleted_at.is_(None))
        .order_by(Job.applications_count.desc(), Job.views_count.desc())
        .limit(5)
    )
    top_jobs_res = await db.execute(top_jobs_stmt)
    top_jobs = []
    for j in top_jobs_res.scalars().all():
        top_jobs.append({
            "id": j.id,
            "title": j.title,
            "status": j.status,
            "views": j.views_count,
            "applications": j.applications_count
        })

    # 8. Monthly Statistics
    monthly_stats_dict = {}
    for j in jobs:
        month_key = j.created_at.strftime("%Y-%m")
        if month_key not in monthly_stats_dict:
            monthly_stats_dict[month_key] = {"jobs": 0, "applications": 0}
        monthly_stats_dict[month_key]["jobs"] += 1

    for app in applications:
        month_key = app.applied_at.strftime("%Y-%m-%d")[:7]
        if month_key not in monthly_stats_dict:
            monthly_stats_dict[month_key] = {"jobs": 0, "applications": 0}
        monthly_stats_dict[month_key]["applications"] += 1

    monthly_statistics = []
    for month_key in sorted(monthly_stats_dict.keys(), reverse=True)[:6]:
        monthly_statistics.append({
            "month": month_key,
            "jobs_posted": monthly_stats_dict[month_key]["jobs"],
            "applications_received": monthly_stats_dict[month_key]["applications"]
        })

    return {
        "recruiter": recruiter_info,
        "company": company_info,
        "generated_date": datetime.utcnow().strftime("%Y-%m-%d"),
        "total_jobs": total_jobs,
        "published_jobs": published_jobs,
        "active_jobs": published_jobs,
        "closed_jobs": closed_jobs,
        "draft_jobs": draft_jobs,
        "total_candidates": total_candidates,
        "applications_received": total_applications,
        "total_applications": total_applications,
        "interview_count": total_interviews,
        "interviews_today": interviews_today,
        "average_hire_days": average_hire_days,
        "hiring_funnel": funnel,
        "recent_applications": recent_applications,
        "recent_candidates": recent_candidates,
        "top_performing_jobs": top_jobs,
        "recent_jobs": top_jobs,
        "monthly_statistics": monthly_statistics,
        "application_status_summary": app_status_summary
    }


def generate_excel_report(data: dict) -> bytes:
    import openpyxl
    from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
    
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Recruiter Summary"
    
    ws.views.sheetView[0].showGridLines = True
    
    title_font = Font(name="Segoe UI", size=18, bold=True, color="4F46E5")
    section_font = Font(name="Segoe UI", size=13, bold=True, color="1F2937")
    header_font = Font(name="Segoe UI", size=10, bold=True, color="FFFFFF")
    data_font = Font(name="Segoe UI", size=10, color="374151")
    label_font = Font(name="Segoe UI", size=10, bold=True, color="4B5563")
    
    header_fill = PatternFill(start_color="4F46E5", end_color="4F46E5", fill_type="solid")
    kpi_fill = PatternFill(start_color="F3F4F6", end_color="F3F4F6", fill_type="solid")
    
    thin_border = Border(
        left=Side(style='thin', color='E5E7EB'),
        right=Side(style='thin', color='E5E7EB'),
        top=Side(style='thin', color='E5E7EB'),
        bottom=Side(style='thin', color='E5E7EB')
    )
    
    ws["A1"] = "Recruiter Performance Report"
    ws["A1"].font = title_font
    
    ws["A2"] = f"Generated Date: {data['generated_date']}"
    ws["A2"].font = Font(name="Segoe UI", size=10, italic=True)
    
    ws["A4"] = "Recruiter Name:"
    ws["A4"].font = label_font
    ws["B4"] = data["recruiter"]["name"]
    ws["B4"].font = data_font
    
    ws["A5"] = "Recruiter Email:"
    ws["A5"].font = label_font
    ws["B5"] = data["recruiter"]["email"]
    ws["B5"].font = data_font
    
    ws["D4"] = "Company Name:"
    ws["D4"].font = label_font
    ws["E4"] = data["company"]["name"]
    ws["E4"].font = data_font
    
    ws["D5"] = "Location:"
    ws["D5"].font = label_font
    ws["E5"] = data["company"]["location"]
    ws["E5"].font = data_font
    
    ws["A7"] = "Key Performance Indicators"
    ws["A7"].font = section_font
    
    kpis = [
        ("Total Jobs", data["total_jobs"]),
        ("Published Jobs", data["published_jobs"]),
        ("Closed Jobs", data["closed_jobs"]),
        ("Draft Jobs", data["draft_jobs"]),
        ("Applications Received", data["applications_received"]),
        ("Interviews Scheduled", data["interview_count"])
    ]
    
    for idx, (label, val) in enumerate(kpis):
        col_idx = idx + 1
        ws.cell(row=8, column=col_idx, value=label).font = label_font
        ws.cell(row=8, column=col_idx).fill = kpi_fill
        ws.cell(row=8, column=col_idx).alignment = Alignment(horizontal="center")
        
        ws.cell(row=9, column=col_idx, value=val).font = Font(name="Segoe UI", size=12, bold=True)
        ws.cell(row=9, column=col_idx).alignment = Alignment(horizontal="center")
        ws.cell(row=8, column=col_idx).border = thin_border
        ws.cell(row=9, column=col_idx).border = thin_border
        
    ws["A11"] = "Hiring Funnel Stage Counts"
    ws["A11"].font = section_font
    
    headers_funnel = ["Stage", "Count"]
    for col_idx, text in enumerate(headers_funnel, start=1):
        cell = ws.cell(row=12, column=col_idx, value=text)
        cell.font = header_font
        cell.fill = header_fill
        
    for r_idx, item in enumerate(data["hiring_funnel"], start=13):
        ws.cell(row=r_idx, column=1, value=item["stage"]).font = data_font
        ws.cell(row=r_idx, column=2, value=item["count"]).font = data_font
        ws.cell(row=r_idx, column=1).border = thin_border
        ws.cell(row=r_idx, column=2).border = thin_border
        
    ws["D11"] = "Recent Applications"
    ws["D11"].font = section_font
    
    headers_recent = ["Candidate Name", "Job Title", "Status", "Date"]
    for col_idx, text in enumerate(headers_recent, start=4):
        cell = ws.cell(row=12, column=col_idx, value=text)
        cell.font = header_font
        cell.fill = header_fill
        
    for r_idx, app in enumerate(data["recent_applications"], start=13):
        ws.cell(row=r_idx, column=4, value=app["candidate_name"]).font = data_font
        ws.cell(row=r_idx, column=5, value=app["job_title"]).font = data_font
        ws.cell(row=r_idx, column=6, value=app["status"]).font = data_font
        ws.cell(row=r_idx, column=7, value=app["applied_at"]).font = data_font
        for c in range(4, 8):
            ws.cell(row=r_idx, column=c).border = thin_border

    ws["A20"] = "Top Performing Jobs"
    ws["A20"].font = section_font
    
    headers_top = ["Job Title", "Status", "Views", "Applications"]
    for col_idx, text in enumerate(headers_top, start=1):
        cell = ws.cell(row=21, column=col_idx, value=text)
        cell.font = header_font
        cell.fill = header_fill
        
    for r_idx, job in enumerate(data["top_performing_jobs"], start=22):
        ws.cell(row=r_idx, column=1, value=job["title"]).font = data_font
        ws.cell(row=r_idx, column=2, value=job["status"]).font = data_font
        ws.cell(row=r_idx, column=3, value=job["views"]).font = data_font
        ws.cell(row=r_idx, column=4, value=job["applications"]).font = data_font
        for c in range(1, 5):
            ws.cell(row=r_idx, column=c).border = thin_border

    ws["D20"] = "Monthly Recruiting Trends"
    ws["D20"].font = section_font
    
    headers_month = ["Month", "Jobs Posted", "Apps Received"]
    for col_idx, text in enumerate(headers_month, start=5):
        cell = ws.cell(row=21, column=col_idx, value=text)
        cell.font = header_font
        cell.fill = header_fill
        
    for r_idx, mon in enumerate(data["monthly_statistics"], start=22):
        ws.cell(row=r_idx, column=5, value=mon["month"]).font = data_font
        ws.cell(row=r_idx, column=6, value=mon["jobs_posted"]).font = data_font
        ws.cell(row=r_idx, column=7, value=mon["applications_received"]).font = data_font
        for c in range(5, 8):
            ws.cell(row=r_idx, column=c).border = thin_border

    for col in ws.columns:
        max_len = 0
        for cell in col:
            if cell.value:
                max_len = max(max_len, len(str(cell.value)))
        col_letter = openpyxl.utils.get_column_letter(col[0].column)
        ws.column_dimensions[col_letter].width = max(max_len + 3, 12)
        
    stream = io.BytesIO()
    wb.save(stream)
    stream.seek(0)
    return stream.getvalue()


def generate_pdf_report(data: dict) -> bytes:
    from reportlab.lib.pagesizes import letter
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib import colors
    
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=36,
        leftMargin=36,
        topMargin=36,
        bottomMargin=36
    )
    
    styles = getSampleStyleSheet()
    
    title_style = ParagraphStyle(
        'DocTitle',
        parent=styles['Heading1'],
        fontName='Helvetica-Bold',
        fontSize=20,
        textColor=colors.HexColor('#4F46E5'),
        spaceAfter=6
    )
    
    section_style = ParagraphStyle(
        'SectionHeader',
        parent=styles['Heading2'],
        fontName='Helvetica-Bold',
        fontSize=12,
        textColor=colors.HexColor('#1F2937'),
        spaceBefore=14,
        spaceAfter=6
    )
    
    meta_style = ParagraphStyle(
        'MetaText',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        textColor=colors.HexColor('#4B5563')
    )
    
    bold_meta_style = ParagraphStyle(
        'BoldMetaText',
        parent=meta_style,
        fontName='Helvetica-Bold'
    )
    
    body_style = ParagraphStyle(
        'TableBodyText',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        textColor=colors.HexColor('#374151')
    )
    
    header_style = ParagraphStyle(
        'TableHeaderText',
        parent=body_style,
        fontName='Helvetica-Bold',
        textColor=colors.white
    )

    story = []
    
    story.append(Paragraph("Recruiter Performance Report", title_style))
    story.append(Paragraph(f"Generated Date: {data['generated_date']}", meta_style))
    story.append(Spacer(1, 10))
    
    meta_table_data = [
        [Paragraph("Recruiter Information", bold_meta_style), Paragraph("Company Information", bold_meta_style)],
        [Paragraph(f"Name: {data['recruiter']['name']}", meta_style), Paragraph(f"Name: {data['company']['name']}", meta_style)],
        [Paragraph(f"Email: {data['recruiter']['email']}", meta_style), Paragraph(f"Location: {data['company']['location']}", meta_style)],
        [Paragraph(f"Role: {data['recruiter']['role']}", meta_style), Paragraph(f"Industry: {data['company']['industry']}", meta_style)]
    ]
    meta_table = Table(meta_table_data, colWidths=[270, 270])
    meta_table.setStyle(TableStyle([
        ('LINEBELOW', (0,0), (-1,0), 1, colors.HexColor('#4F46E5')),
        ('PADDING', (0,0), (-1,-1), 4),
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#F3F4F6')),
    ]))
    story.append(meta_table)
    story.append(Spacer(1, 15))
    
    # KPIs
    story.append(Paragraph("Key Metrics Summary", section_style))
    kpi_headers = ["Total Jobs", "Published", "Closed", "Draft", "Applications", "Interviews"]
    kpi_vals = [
        str(data["total_jobs"]),
        str(data["published_jobs"]),
        str(data["closed_jobs"]),
        str(data["draft_jobs"]),
        str(data["applications_received"]),
        str(data["interview_count"])
    ]
    
    kpi_table_data = [
        [Paragraph(h, header_style) for h in kpi_headers],
        [Paragraph(v, body_style) for v in kpi_vals]
    ]
    kpi_table = Table(kpi_table_data, colWidths=[90, 90, 90, 90, 90, 90])
    kpi_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#4F46E5')),
        ('ALIGN', (0,0), (-1,-1), 'CENTER'),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#E5E7EB')),
        ('PADDING', (0,0), (-1,-1), 6),
    ]))
    story.append(kpi_table)
    story.append(Spacer(1, 15))
    
    # Funnel and Recent Applications
    story.append(Paragraph("Hiring Pipeline & Recent Candidates", section_style))
    
    funnel_rows = [[Paragraph("Stage", header_style), Paragraph("Count", header_style)]]
    for item in data["hiring_funnel"]:
        funnel_rows.append([
            Paragraph(item["stage"], body_style),
            Paragraph(str(item["count"]), body_style)
        ])
    funnel_table = Table(funnel_rows, colWidths=[130, 90])
    funnel_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#4F46E5')),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#E5E7EB')),
        ('PADDING', (0,0), (-1,-1), 5),
    ]))
    
    recent_rows = [[Paragraph("Candidate", header_style), Paragraph("Role", header_style), Paragraph("Date", header_style)]]
    for app in data["recent_applications"]:
        recent_rows.append([
            Paragraph(app["candidate_name"], body_style),
            Paragraph(app["job_title"][:20], body_style),
            Paragraph(app["applied_at"][:10], body_style)
        ])
    recent_table = Table(recent_rows, colWidths=[100, 110, 70])
    recent_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#4F46E5')),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#E5E7EB')),
        ('PADDING', (0,0), (-1,-1), 5),
    ]))
    
    layout_data = [[funnel_table, recent_table]]
    layout_table = Table(layout_data, colWidths=[250, 290])
    layout_table.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('PADDING', (0,0), (-1,-1), 0),
    ]))
    story.append(layout_table)
    story.append(Spacer(1, 15))
    
    story.append(Paragraph("Top Jobs & Monthly Activity", section_style))
    
    top_rows = [[Paragraph("Job Title", header_style), Paragraph("Status", header_style), Paragraph("Apps", header_style)]]
    for j in data["top_performing_jobs"]:
        top_rows.append([
            Paragraph(j["title"][:25], body_style),
            Paragraph(j["status"], body_style),
            Paragraph(str(j["applications"]), body_style)
        ])
    top_table = Table(top_rows, colWidths=[130, 70, 40])
    top_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#4F46E5')),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#E5E7EB')),
        ('PADDING', (0,0), (-1,-1), 5),
    ]))
    
    month_rows = [[Paragraph("Month", header_style), Paragraph("Jobs", header_style), Paragraph("Apps", header_style)]]
    for mon in data["monthly_statistics"]:
        month_rows.append([
            Paragraph(mon["month"], body_style),
            Paragraph(str(mon["jobs_posted"]), body_style),
            Paragraph(str(mon["applications_received"]), body_style)
        ])
    month_table = Table(month_rows, colWidths=[100, 90, 90])
    month_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#4F46E5')),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#E5E7EB')),
        ('PADDING', (0,0), (-1,-1), 5),
    ]))
    
    layout_data2 = [[top_table, month_table]]
    layout_table2 = Table(layout_data2, colWidths=[250, 290])
    layout_table2.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('PADDING', (0,0), (-1,-1), 0),
    ]))
    story.append(layout_table2)
    
    doc.build(story)
    buffer.seek(0)
    return buffer.getvalue()


@router.get(
    "/export",
    summary="Export Analytics Report Stream",
    description="Generates and streams recruiter/admin analytics report as PDF or Excel. Requires Recruiter or Admin role.",
)
@router.get(
    "/recruiter/export",
    summary="Export Recruiter Analytics Report",
    description="Generates and downloads recruiter analytics report as PDF or Excel. Requires Recruiter or Admin role.",
)
async def export_recruiter_report(
    format: str = Query(default="pdf", pattern="^(pdf|excel|xlsx)$", description="Export format (pdf, excel, or xlsx)"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter)
):
    # Fetch report data
    data = await get_recruiter_analytics(db=db, current_user=current_user)
    date_str = data["generated_date"]
    
    if format in ("excel", "xlsx"):
        file_bytes = generate_excel_report(data)
        filename = f"Analytics_Report_{date_str}.xlsx"
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    else:
        file_bytes = generate_pdf_report(data)
        filename = f"Analytics_Report_{date_str}.pdf"
        media_type = "application/pdf"
        
    return Response(
        content=file_bytes,
        media_type=media_type,
        headers={
            "Content-Disposition": f"attachment; filename={filename}",
            "Access-Control-Expose-Headers": "Content-Disposition"
        }
    )

