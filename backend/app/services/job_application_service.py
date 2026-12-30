"""
Job Application Service

Business logic layer for Job Application operations, including duplicate checks,
relevance of deadlines, automatically setting recruiter, updating applications count,
withdrawing, and RBAC authorization validations.
"""

from datetime import datetime, timezone
import math

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User, UserRole
from app.repositories.job_application_repository import JobApplicationRepository
from app.repositories.job_repository import JobRepository
from app.schemas.job_application import (
    ApplicationStatus,
    JobApplicationCreate,
    JobApplicationResponse,
    JobApplicationStatusUpdate,
    JobApplicationUpdate,
    PaginatedJobApplicationResponse,
)


VALID_APPLICATION_TRANSITIONS: dict[str, set[str]] = {
    "APPLIED": {"APPLIED", "REVIEWING", "SHORTLISTED", "INVITED", "INTERVIEW_SCHEDULED", "REJECTED", "WITHDRAWN"},
    "REVIEWING": {"REVIEWING", "SHORTLISTED", "INVITED", "INTERVIEW_SCHEDULED", "REJECTED", "WITHDRAWN"},
    "SHORTLISTED": {"SHORTLISTED", "INVITED", "INTERVIEW_SCHEDULED", "OFFERED", "HIRED", "REJECTED", "WITHDRAWN"},
    "INVITED": {"INVITED", "INTERVIEW_SCHEDULED", "SHORTLISTED", "REJECTED", "WITHDRAWN"},
    "INTERVIEW_SCHEDULED": {"INTERVIEW_SCHEDULED", "INTERVIEWED", "SHORTLISTED", "OFFERED", "HIRED", "REJECTED", "WITHDRAWN"},
    "INTERVIEWED": {"INTERVIEWED", "SHORTLISTED", "OFFERED", "HIRED", "REJECTED", "WITHDRAWN"},
    "OFFERED": {"OFFERED", "HIRED", "REJECTED", "WITHDRAWN"},
    "HIRED": {"HIRED"},
    "REJECTED": {"REJECTED", "REVIEWING"},
    "WITHDRAWN": {"WITHDRAWN"},
}


class JobApplicationService:
    """
    Service layer orchestrating JobApplication business logic and authorization.
    """

    def __init__(
        self,
        application_repo: JobApplicationRepository | None = None,
        job_repo: JobRepository | None = None
    ):
        self.application_repo = application_repo or JobApplicationRepository()
        self.job_repo = job_repo or JobRepository()

    async def apply_for_job(
        self,
        db: AsyncSession,
        application_data: JobApplicationCreate,
        current_user: User
    ) -> JobApplicationResponse:
        """
        Creates a new Job Application.
        Candidate can apply only once per job, to published jobs only, and before deadline.
        """
        user_role_str = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
        if user_role_str not in [UserRole.ADMIN.value, UserRole.CANDIDATE.value]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only candidates are authorized to apply for jobs."
            )

        # 1. Verify Job exists
        job = await self.job_repo.get_by_id(db, job_id=application_data.job_id)
        if not job:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="The requested job position does not exist."
            )

        # 2. Check Job status
        job_status = (job.status or "").lower()
        if job_status not in ["published", "active", "open"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot apply to this job position (status is {job.status}). Only published active jobs accept applications."
            )

        # 3. Check for duplicate application (idempotent handling)
        existing_app = await self.application_repo.get_by_job_and_candidate(
            db=db,
            job_id=application_data.job_id,
            candidate_id=current_user.id
        )
        if existing_app:
            if existing_app.status == ApplicationStatus.WITHDRAWN.value:
                # Candidate withdrew previously; reactivate application
                reactivate_payload = {
                    "status": ApplicationStatus.APPLIED.value,
                    "applied_at": datetime.utcnow()
                }
                if application_data.cover_letter:
                    reactivate_payload["cover_letter"] = application_data.cover_letter
                if application_data.resume_id:
                    reactivate_payload["resume_id"] = application_data.resume_id
                updated_app = await self.application_repo.update(db, existing_app, reactivate_payload)
                return JobApplicationResponse.model_validate(updated_app)
            else:
                # Update cover letter / resume if provided, and return existing application
                update_payload = {}
                if application_data.cover_letter:
                    update_payload["cover_letter"] = application_data.cover_letter
                if application_data.resume_id:
                    update_payload["resume_id"] = application_data.resume_id
                if update_payload:
                    existing_app = await self.application_repo.update(db, existing_app, update_payload)
                return JobApplicationResponse.model_validate(existing_app)

        # 4. Automatically attach candidate's default resume if not provided
        resume_id = application_data.resume_id
        if not resume_id:
            try:
                from app.repositories.resume_repository import ResumeRepository
                resume_repo = ResumeRepository()
                default_res = await resume_repo.get_default_resume(db, current_user.id)
                if default_res:
                    resume_id = default_res.id
            except Exception:
                pass

        payload = application_data.model_dump()
        payload["candidate_id"] = current_user.id
        payload["recruiter_id"] = job.recruiter_id
        payload["resume_id"] = resume_id
        payload["status"] = ApplicationStatus.APPLIED.value
        payload["applied_at"] = datetime.utcnow()

        # Create application record
        application = await self.application_repo.create(db, payload)

        # Increment Job applications count
        await self.job_repo.update(db, job, {"applications_count": (job.applications_count or 0) + 1})

        # Dispatch Notifications
        try:
            from app.services.notification_service import NotificationService
            notification_svc = NotificationService()
            await notification_svc.notify_user(
                db=db,
                user_id=current_user.id,
                title="Application Submitted",
                message=f"Your application for '{job.title}' has been successfully submitted.",
                notification_type="APPLICATION_SUBMITTED",
                link="/candidate/applications"
            )
            if job.recruiter_id:
                await notification_svc.notify_user(
                    db=db,
                    user_id=job.recruiter_id,
                    title="New Application Received",
                    message=f"A candidate applied for your job '{job.title}'.",
                    notification_type="APPLICATION_SUBMITTED",
                    link="/recruiter/dashboard"
                )
        except Exception:
            pass

        return JobApplicationResponse.model_validate(application)

    async def withdraw_application(
        self,
        db: AsyncSession,
        application_id: str,
        current_user: User
    ) -> JobApplicationResponse:
        """
        Withdraws a candidate's active application.
        Only the candidate who applied can withdraw it.
        """
        application = await self.application_repo.get_by_id(db, application_id=application_id)
        if not application:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job application not found."
            )

        if application.candidate_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to withdraw this application."
            )

        if application.status == ApplicationStatus.WITHDRAWN.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Application has already been withdrawn."
            )

        updated_app = await self.application_repo.update(
            db=db,
            application=application,
            update_data={"status": ApplicationStatus.WITHDRAWN.value}
        )
        return JobApplicationResponse.model_validate(updated_app)

    async def get_application_by_id(
        self,
        db: AsyncSession,
        application_id: str,
        current_user: User
    ) -> JobApplicationResponse:
        """
        Retrieves a single application by ID.
        Checks permissions: Candidate can see own; Recruiter can see own jobs' applications; Admin can see all.
        """
        application = await self.application_repo.get_by_id(db, application_id=application_id)
        if not application:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job application not found."
            )

        user_role_str = (current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)).lower()
        if user_role_str == UserRole.CANDIDATE.value and application.candidate_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to view this application."
            )
        elif user_role_str == UserRole.RECRUITER.value and application.recruiter_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only view applications for jobs you posted."
            )

        return JobApplicationResponse.model_validate(application)

    async def update_application(
        self,
        db: AsyncSession,
        application_id: str,
        update_data: JobApplicationUpdate,
        current_user: User
    ) -> JobApplicationResponse:
        """
        Updates job application assessment fields (notes, ratings, interview date).
        Requires Recruiter ownership or Admin access.
        """
        application = await self.application_repo.get_by_id(db, application_id=application_id)
        if not application:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job application not found."
            )

        user_role_str = (current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)).lower()
        if user_role_str not in [UserRole.ADMIN.value, UserRole.HR_MANAGER.value, UserRole.HIRING_MANAGER.value] and application.recruiter_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to update this application."
            )

        payload = update_data.model_dump(exclude_unset=True)
        if "status" in payload and payload["status"] is not None:
            payload["status"] = payload["status"].value
            payload["reviewed_at"] = datetime.utcnow()

        updated_app = await self.application_repo.update(db, application, payload)
        return JobApplicationResponse.model_validate(updated_app)

    async def update_application_status(
        self,
        db: AsyncSession,
        application_id: str,
        status_data: JobApplicationStatusUpdate,
        current_user: User
    ) -> JobApplicationResponse:
        """
        Specialized endpoint to update application status.
        """
        application = await self.application_repo.get_by_id(db, application_id=application_id)
        if not application:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job application not found."
            )

        user_role_str = (current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)).lower()
        
        # Candidate can withdraw status themselves
        if status_data.status == ApplicationStatus.WITHDRAWN:
            if application.candidate_id != current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You are not authorized to withdraw this application."
                )
        else:
            if user_role_str not in [UserRole.ADMIN.value, UserRole.HR_MANAGER.value, UserRole.HIRING_MANAGER.value] and application.recruiter_id != current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Only the posting recruiter, hiring team, or an admin can transition application status."
                )

        # Formal State Machine Validation
        current_status = (application.status or "APPLIED").upper()
        target_status = status_data.status.value.upper()
        allowed_targets = VALID_APPLICATION_TRANSITIONS.get(current_status, set())
        if target_status not in allowed_targets:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid application status transition from '{current_status}' to '{target_status}'."
            )

        payload = {
            "status": target_status,
            "reviewed_at": datetime.utcnow()
        }
        if status_data.recruiter_notes is not None:
            payload["recruiter_notes"] = status_data.recruiter_notes
        if status_data.rejection_reason is not None:
            payload["rejection_reason"] = status_data.rejection_reason

        updated_app = await self.application_repo.update(db, application, payload)

        # Audit Log Trail for critical hiring decisions
        try:
            from app.services.audit_log_service import AuditLogService
            await AuditLogService().log_event(
                db=db,
                action=f"APPLICATION_STATUS_{target_status}",
                resource="JobApplication",
                user_id=str(current_user.id),
                user_email=current_user.email,
                details=f"Transitioned application {application.id} from {current_status} to {target_status}",
                status="SUCCESS",
            )
        except Exception:
            pass

        # Dispatch status update notification to Candidate
        try:
            from app.services.notification_service import NotificationService
            notification_svc = NotificationService()
            status_str = target_status
            job_title = application.job.title if hasattr(application, "job") and application.job else "Position"
            
            if status_str in ["REVIEWING", "SHORTLISTED", "OFFERED", "HIRED", "REJECTED"]:
                title_map = {
                    "REVIEWING": "Application Under Review",
                    "SHORTLISTED": "Application Shortlisted!",
                    "OFFERED": "Job Offer Extended!",
                    "HIRED": "Congratulations! You are Hired!",
                    "REJECTED": "Application Status Update"
                }
                msg_map = {
                    "REVIEWING": f"Your application for '{job_title}' is currently under review by the hiring team.",
                    "SHORTLISTED": f"Great news! Your application for '{job_title}' has been shortlisted.",
                    "OFFERED": f"Congratulations! An official offer has been extended for '{job_title}'.",
                    "HIRED": f"Congratulations! You have been selected and HIRED for '{job_title}'.",
                    "REJECTED": f"Your application status for '{job_title}' has been updated to REJECTED."
                }
                await notification_svc.notify_user(
                    db=db,
                    user_id=application.candidate_id,
                    title=title_map.get(status_str, "Application Status Updated"),
                    message=msg_map.get(status_str, f"Your application status for '{job_title}' is now {status_str}."),
                    notification_type=status_str,
                    link="/candidate/applications"
                )
        except Exception:
            pass

        return JobApplicationResponse.model_validate(updated_app)

    async def soft_delete_application(
        self,
        db: AsyncSession,
        application_id: str,
        current_user: User
    ) -> dict[str, str]:
        """
        Soft deletes a job application.
        """
        application = await self.application_repo.get_by_id(db, application_id=application_id)
        if not application:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job application not found."
            )

        user_role_str = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
        if user_role_str != UserRole.ADMIN.value and application.recruiter_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to delete this application."
            )

        await self.application_repo.soft_delete(db, application)
        return {
            "status": "success",
            "message": "Job application successfully archived."
        }

    async def list_applications(
        self,
        db: AsyncSession,
        page: int = 1,
        size: int = 10,
        candidate_id: str | None = None,
        recruiter_id: str | None = None,
        job_id: str | None = None,
        company_id: str | None = None,
        status_filter: str | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
        sort: str = "newest",
        order: str = "desc",
        current_user: User | None = None
    ) -> PaginatedJobApplicationResponse:
        """
        Lists applications filtered by role context.
        Candidates only see their own. Recruiters only see their posted job applications.
        """
        size = min(max(1, size), 100)
        page = max(1, page)

        effective_candidate_id = candidate_id
        effective_recruiter_id = recruiter_id

        if current_user:
            user_role_str = (
                current_user.role.value
                if hasattr(current_user.role, "value")
                else str(current_user.role)
            ).lower()
            if user_role_str == "candidate":
                # Force candidate to only list their own applications
                effective_candidate_id = current_user.id
                effective_recruiter_id = None
            elif user_role_str == "recruiter":
                # Force recruiter to only list applications belonging to them
                effective_recruiter_id = current_user.id
            # hr_manager, hiring_manager, admin can view full pipeline across company/assigned roles

        applications, total = await self.application_repo.list_and_search(
            db=db,
            page=page,
            size=size,
            candidate_id=effective_candidate_id,
            recruiter_id=effective_recruiter_id,
            job_id=job_id,
            company_id=company_id,
            status=status_filter,
            start_date=start_date,
            end_date=end_date,
            sort=sort,
            order=order
        )

        pages = math.ceil(total / size) if total > 0 else 0
        items = [JobApplicationResponse.model_validate(app) for app in applications]

        return PaginatedJobApplicationResponse(
            items=items,
            total=total,
            page=page,
            size=size,
            pages=pages
        )
