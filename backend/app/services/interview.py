from datetime import datetime
import logging
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.interview import Interview, InterviewStatus
from app.models.job import Job
from app.models.job_application import JobApplication
from app.repositories.interview import InterviewRepository
from app.schemas.interview import (
    InterviewCreate,
    InterviewUpdate,
    InterviewFeedback,
)

logger = logging.getLogger(__name__)


class InterviewService:

    def __init__(self):
        self.repository = InterviewRepository()

    async def create_interview(
        self,
        db: AsyncSession,
        interview_data: InterviewCreate,
    ) -> Interview:

        data_dict = interview_data.model_dump()

        # Enforce VIDEO ONLY for new interview creation
        data_dict["interview_type"] = "VIDEO"

        # Convert string ISO dates to Python datetime objects for SQLAlchemy DateTime columns
        for date_field in ["scheduled_date", "start_time", "end_time"]:
            val = data_dict.get(date_field)
            if isinstance(val, str) and val.strip():
                try:
                    data_dict[date_field] = datetime.fromisoformat(val.replace("Z", "+00:00")).replace(tzinfo=None)
                except Exception as e:
                    logger.warning(f"Could not parse datetime field {date_field}: {e}")

        # Convert UUID objects to str for SQLAlchemy compatibility
        for k, v in list(data_dict.items()):
            if v is not None and not isinstance(v, (str, int, float, bool, dict, list, datetime)):
                data_dict[k] = str(v)

        # Lookup Job details if company_id or recruiter_id is missing
        if data_dict.get("job_id") and (not data_dict.get("company_id") or not data_dict.get("recruiter_id")):
            job_stmt = select(Job).where(Job.id == data_dict["job_id"])
            job_res = await db.execute(job_stmt)
            job = job_res.scalar_one_or_none()
            if job:
                if not data_dict.get("company_id"):
                    data_dict["company_id"] = job.company_id
                if not data_dict.get("recruiter_id"):
                    data_dict["recruiter_id"] = job.recruiter_id

        # Ensure application_id is non-null by resolving or creating JobApplication record
        if not data_dict.get("application_id") and data_dict.get("candidate_id") and data_dict.get("job_id"):
            app_stmt = select(JobApplication).where(
                JobApplication.candidate_id == data_dict["candidate_id"],
                JobApplication.job_id == data_dict["job_id"]
            )
            app_res = await db.execute(app_stmt)
            job_app = app_res.scalars().first()
            if job_app:
                data_dict["application_id"] = job_app.id
            else:
                new_app = JobApplication(
                    job_id=data_dict["job_id"],
                    candidate_id=data_dict["candidate_id"],
                    recruiter_id=data_dict.get("recruiter_id"),
                    status="SHORTLISTED",
                    cover_letter="Scheduled via Candidate Talent Directory"
                )
                db.add(new_app)
                await db.flush()
                await db.refresh(new_app)
                data_dict["application_id"] = new_app.id

        allow_reassign = bool(data_dict.pop("allow_reassign", False))

        # Prevent creating duplicate active interviews for the same application or candidate+job
        lookup_conditions = []
        if data_dict.get("application_id"):
            lookup_conditions.append(Interview.application_id == data_dict["application_id"])
        if data_dict.get("candidate_id") and data_dict.get("job_id"):
            lookup_conditions.append(
                (Interview.candidate_id == data_dict["candidate_id"]) &
                (Interview.job_id == data_dict["job_id"])
            )

        if lookup_conditions:
            from sqlalchemy import or_
            existing_stmt = select(Interview).where(
                or_(*lookup_conditions),
                Interview.interview_status.in_(["SCHEDULED", "WAITING", "IN_PROGRESS"])
            )
            existing_res = await db.execute(existing_stmt)
            existing_interview = existing_res.scalars().first()
            if existing_interview:
                if allow_reassign:
                    logger.info(f"Reassigning existing interview {existing_interview.id} for candidate {data_dict.get('candidate_id')}")
                    existing_interview.scheduled_date = data_dict.get("scheduled_date", existing_interview.scheduled_date)
                    existing_interview.start_time = data_dict.get("start_time", existing_interview.start_time)
                    existing_interview.end_time = data_dict.get("end_time", existing_interview.end_time)
                    existing_interview.interview_round = data_dict.get("interview_round", existing_interview.interview_round)
                    existing_interview.interview_status = "SCHEDULED"
                    if data_dict.get("recruiter_id"):
                        existing_interview.recruiter_id = data_dict.get("recruiter_id")
                    await db.commit()
                    await db.refresh(existing_interview)
                    return existing_interview
                else:
                    logger.info(f"Returning existing active interview {existing_interview.id} for candidate {data_dict.get('candidate_id')}")
                    return await self.repository.get_by_id(db, existing_interview.id)

        if not data_dict.get("interviewer_name"):
            data_dict["interviewer_name"] = "AI Interviewer"
        if not data_dict.get("interviewer_email"):
            data_dict["interviewer_email"] = "interviewer@recruitai.com"
        if not data_dict.get("start_time"):
            data_dict["start_time"] = data_dict.get("scheduled_date")
        if not data_dict.get("end_time"):
            data_dict["end_time"] = data_dict.get("scheduled_date")

        try:
            interview = Interview(**data_dict)
            created_interview = await self.repository.create(db, interview)
        except Exception as err:
            logger.error(f"Error creating interview record: {err}", exc_info=True)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to create interview record: {str(err)}"
            )

        # Automatically update JobApplication status
        if interview.application_id:
            try:
                app_stmt = select(JobApplication).where(JobApplication.id == interview.application_id)
                app_res = await db.execute(app_stmt)
                job_app = app_res.scalar_one_or_none()
                if job_app:
                    job_app.status = "INTERVIEW_SCHEDULED"
                    job_app.interview_date = interview.scheduled_date
                    await db.commit()
            except Exception as e:
                logger.warning(f"Failed updating JobApplication status: {e}")

        # Dispatch notification to candidate
        try:
            from app.services.notification_service import NotificationService
            notification_svc = NotificationService()
            sched_val = interview.scheduled_date
            sched_str = sched_val.strftime("%b %d, %Y at %H:%M") if hasattr(sched_val, "strftime") else str(sched_val)
            await notification_svc.notify_user(
                db=db,
                user_id=interview.candidate_id,
                title="Interview Scheduled!",
                message=f"An AI interview has been scheduled for {sched_str}.",
                notification_type="INTERVIEW_SCHEDULED",
                link=f"/candidate/interviews/{interview.id}"
            )
        except Exception as e:
            logger.warning(f"Failed dispatching interview notification: {e}")

        return created_interview

    async def batch_assign_interviews(
        self,
        db: AsyncSession,
        recruiter_id: str,
        batch_data: Any,
    ) -> dict:
        """
        Assigns AI interviews to multiple candidates in bulk with duplicate protection and application sync.
        """
        candidate_ids = list(dict.fromkeys(batch_data.candidate_ids))  # deduplicate
        job_id = batch_data.job_id
        scheduled_date = batch_data.scheduled_date
        interview_round = batch_data.interview_round or "TECHNICAL"
        interview_type = batch_data.interview_type or "VIDEO"
        allow_reassign = batch_data.allow_reassign

        assigned_count = 0
        reassigned_count = 0
        skipped_count = 0
        assigned_list = []

        for cand_id in candidate_ids:
            try:
                # Check for existing active interview
                lookup_stmt = select(Interview).where(
                    Interview.candidate_id == cand_id,
                    Interview.job_id == job_id,
                    Interview.interview_status.in_(["SCHEDULED", "WAITING", "IN_PROGRESS"])
                )
                lookup_res = await db.execute(lookup_stmt)
                existing = lookup_res.scalars().first()

                if existing:
                    if allow_reassign:
                        existing.scheduled_date = scheduled_date
                        existing.interview_round = interview_round
                        existing.interview_type = interview_type
                        existing.interview_status = "SCHEDULED"
                        existing.recruiter_id = recruiter_id
                        await db.commit()
                        await db.refresh(existing)
                        reassigned_count += 1
                        assigned_list.append({
                            "interview_id": str(existing.id),
                            "candidate_id": cand_id,
                            "status": "reassigned"
                        })
                    else:
                        skipped_count += 1
                        assigned_list.append({
                            "interview_id": str(existing.id),
                            "candidate_id": cand_id,
                            "status": "already_scheduled"
                        })
                    continue

                # Create new interview
                inv_create = InterviewCreate(
                    candidate_id=cand_id,
                    job_id=job_id,
                    recruiter_id=recruiter_id,
                    scheduled_date=scheduled_date,
                    interview_round=interview_round,
                    interview_type=interview_type,
                    allow_reassign=False
                )
                created = await self.create_interview(db, inv_create)
                assigned_count += 1
                assigned_list.append({
                    "interview_id": str(created.id),
                    "candidate_id": cand_id,
                    "status": "assigned"
                })
            except Exception as item_err:
                logger.error(f"Error assigning interview for candidate {cand_id}: {item_err}")
                skipped_count += 1

        return {
            "total_requested": len(candidate_ids),
            "assigned_count": assigned_count,
            "reassigned_count": reassigned_count,
            "skipped_count": skipped_count,
            "assigned_interviews": assigned_list,
            "message": f"Successfully processed {len(candidate_ids)} candidates: {assigned_count} newly assigned, {reassigned_count} reassigned, {skipped_count} skipped/active."
        }

    async def reassign_interview(
        self,
        db: AsyncSession,
        interview_id: str,
        reassign_data: Any,
        recruiter_id: str | None = None,
    ) -> Interview:
        interview = await self.get_interview(db, interview_id)
        interview.scheduled_date = reassign_data.scheduled_date
        if reassign_data.interview_round:
            interview.interview_round = reassign_data.interview_round
        if reassign_data.interview_type:
            interview.interview_type = reassign_data.interview_type
        if reassign_data.interviewer_name:
            interview.interviewer_name = reassign_data.interviewer_name
        if reassign_data.notes:
            interview.recruiter_notes = reassign_data.notes
        if recruiter_id:
            interview.recruiter_id = recruiter_id
        interview.interview_status = "SCHEDULED"

        await db.commit()
        await db.refresh(interview)

        # Notify candidate
        try:
            from app.services.notification_service import NotificationService
            notification_svc = NotificationService()
            sched_val = interview.scheduled_date
            sched_str = sched_val.strftime("%b %d, %Y at %H:%M") if hasattr(sched_val, "strftime") else str(sched_val)
            await notification_svc.notify_user(
                db=db,
                user_id=interview.candidate_id,
                title="Interview Rescheduled",
                message=f"Your interview has been updated to {sched_str}.",
                notification_type="INTERVIEW_SCHEDULED",
                link=f"/candidate/interviews/{interview.id}"
            )
        except Exception as e:
            logger.warning(f"Failed dispatching reassign notification: {e}")

        return interview


    async def get_interview(
        self,
        db: AsyncSession,
        interview_id: str,
    ) -> Interview:

        interview = await self.repository.get_by_id(db, interview_id)

        if not interview:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Interview not found",
            )

        return interview

    async def get_all_interviews(
        self,
        db: AsyncSession,
        skip: int = 0,
        limit: int = 10,
    ):

        return await self.repository.get_all(
            db,
            skip,
            limit,
        )

    async def update_interview(
        self,
        db: AsyncSession,
        interview_id: str,
        interview_data: InterviewUpdate,
    ) -> Interview:

        interview = await self.get_interview(
            db,
            interview_id,
        )

        for key, value in interview_data.model_dump(
            exclude_unset=True
        ).items():
            setattr(interview, key, value)

        return await self.repository.update(
            db,
            interview,
        )

    async def delete_interview(
        self,
        db: AsyncSession,
        interview_id: str,
    ):

        interview = await self.get_interview(
            db,
            interview_id,
        )

        await self.repository.delete(
            db,
            interview,
        )

        return {
            "message": "Interview deleted successfully"
        }

    async def add_feedback(
        self,
        db: AsyncSession,
        interview_id: str,
        feedback: InterviewFeedback,
    ) -> Interview:

        interview = await self.get_interview(
            db,
            interview_id,
        )

        data = feedback.model_dump(exclude_unset=True)

        for key, value in data.items():
            setattr(interview, key, value)

        scores = [
            interview.technical_score or 0,
            interview.communication_score or 0,
            interview.problem_solving_score or 0,
        ]

        interview.overall_score = sum(scores) // len(scores)

        return await self.repository.update(
            db,
            interview,
        )

    async def get_candidate_interviews(
        self,
        db: AsyncSession,
        candidate_id: str,
    ):

        return await self.repository.get_candidate_interviews(
            db,
            candidate_id,
        )

    async def get_recruiter_interviews(
        self,
        db: AsyncSession,
        recruiter_id: str,
    ):

        return await self.repository.get_recruiter_interviews(
            db,
            recruiter_id,
        )

    async def get_company_interviews(
        self,
        db: AsyncSession,
        company_id: str,
    ):

        return await self.repository.get_company_interviews(
            db,
            company_id,
        )

    async def search_interviews(
        self,
        db: AsyncSession,
        keyword: str,
    ):

        return await self.repository.search(
            db,
            keyword,
        )

    async def get_interview_transcript(
        self,
        db: AsyncSession,
        interview_id: str,
    ):
        interview = await self.get_interview(db, interview_id)

        items = []
        if interview.questions:
            for q in interview.questions:
                items.append({
                    "sequence_number": q.sequence_number,
                    "question_id": q.id,
                    "question_text": q.question_text,
                    "question_type": q.question_type,
                    "answer_text": q.answer.transcript if q.answer else None,
                    "answer_duration": q.answer.duration if q.answer else None,
                    "created_at": q.created_at
                })

        return {
            "interview_id": interview.id,
            "candidate_id": interview.candidate_id,
            "job_id": interview.job_id,
            "total_questions": len(items),
            "items": items
        }

    async def get_interview_evaluation(
        self,
        db: AsyncSession,
        interview_id: str,
    ):
        interview = await self.get_interview(db, interview_id)
        if interview.evaluation:
            return interview.evaluation

        # If interview is completed and has recorded scores, synthesize evaluation
        status_val = str(interview.interview_status.value if hasattr(interview.interview_status, "value") else interview.interview_status).upper()
        if status_val == "COMPLETED" and interview.overall_score:
            from app.models.interview_evaluation import InterviewEvaluation
            eval_obj = InterviewEvaluation(
                interview_id=interview.id,
                technical_score=interview.technical_score or 75,
                communication_score=interview.communication_score or 80,
                problem_solving_score=interview.problem_solving_score or 75,
                relevance_score=80,
                overall_score=interview.overall_score,
                strengths=["Demonstrates solid technical communication", "Completed AI video interview session"],
                weaknesses=["Can provide deeper quantitative details in future responses"],
                recommendation=interview.recommendation or "RECOMMEND",
                summary=interview.interviewer_feedback or "AI interview completed successfully."
            )
            return await self.repository.save_evaluation(db, eval_obj)

        return None