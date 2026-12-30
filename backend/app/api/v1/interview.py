"""
Interview API Endpoints
"""

import logging

from fastapi import APIRouter, Depends, HTTPException, Query, status, WebSocket, WebSocketDisconnect
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.session import get_db
from app.dependencies.auth import get_current_active_user, require_hiring_team, require_recruiter
from app.models.user import User
from app.schemas.interview import (
    InterviewCreate,
    InterviewUpdate,
    InterviewFeedback,
    InterviewResponse,
    InterviewStatus,
    InterviewTranscriptResponse,
    InterviewEvaluationResponse,
    InterviewEventCreate,
    InterviewEventResponse,
    InterviewEventAppealRequest,
    InterviewEventReviewRequest,
    BatchInterviewAssignRequest,
    BatchInterviewAssignResult,
    InterviewReassignRequest,
    InterviewInviteRequest,
    InterviewInvitationResponseRequest,
    InterviewCancelRequest,
    InterviewDecisionRequest,
)
from app.services.interview import InterviewService

router = APIRouter(
    prefix="/interview",
    tags=["Interview"],
)

service = InterviewService()
logger = logging.getLogger(__name__)


@router.post(
    "/",
    response_model=InterviewResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Schedule Interview",
    description="Requires Recruiter or Admin role."
)
async def create_interview(
    interview: InterviewCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter),
):
    if not interview.recruiter_id:
        interview.recruiter_id = str(current_user.id)
    return await service.create_interview(db, interview)


@router.post(
    "/batch-assign",
    response_model=BatchInterviewAssignResult,
    status_code=status.HTTP_200_OK,
    summary="Batch Assign Interviews",
    description="Assign interviews to multiple candidates in bulk. Requires Recruiter or Admin role."
)
async def batch_assign_interviews(
    batch_data: BatchInterviewAssignRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter),
):
    return await service.batch_assign_interviews(
        db=db,
        recruiter_id=str(current_user.id),
        batch_data=batch_data
    )


@router.post(
    "/{interview_id}/reassign",
    response_model=InterviewResponse,
    summary="Reassign or Reschedule Interview",
    description="Requires Recruiter or Admin role."
)
async def reassign_interview(
    interview_id: str,
    reassign_data: InterviewReassignRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter),
):
    interview = await service.get_interview(db, interview_id)
    _verify_interview_access(interview, current_user, staff_only=True)
    return await service.reassign_interview(
        db=db,
        interview_id=interview_id,
        reassign_data=reassign_data,
        recruiter_id=str(current_user.id)
    )



@router.post(
    "/invite",
    response_model=InterviewResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Send Interview Invitation",
    description="Invites a candidate to an AI Video interview. Requires Recruiter or Admin role."
)
async def invite_candidate(
    invite_data: InterviewInviteRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter),
):
    return await service.invite_candidate(
        db=db,
        invite_data=invite_data,
        recruiter_id=str(current_user.id)
    )


@router.post(
    "/{interview_id}/respond-invitation",
    response_model=InterviewResponse,
    status_code=status.HTTP_200_OK,
    summary="Accept or Decline Interview Invitation",
    description="Allows the candidate to accept or decline an interview invitation."
)
async def respond_interview_invitation(
    interview_id: str,
    response_data: InterviewInvitationResponseRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    return await service.respond_to_invitation(
        db=db,
        interview_id=interview_id,
        candidate_id=str(current_user.id),
        response_data=response_data
    )


@router.get(
    "/my",
    response_model=list[InterviewResponse],
    summary="Get Current User's Interviews",
    description="Returns interview sessions for the authenticated candidate or hiring team member."
)
async def get_my_interviews(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    user_role = (current_user.role or "").lower()
    if user_role in ["admin", "hr_manager", "hiring_manager"]:
        return await service.get_all_interviews(db, skip=0, limit=100)
    if user_role == "recruiter":
        return await service.get_recruiter_interviews(db, str(current_user.id))
    return await service.get_candidate_interviews(db, str(current_user.id))


def _verify_interview_access(interview, current_user: User, staff_only: bool = False) -> None:
    role = (current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)).lower()
    uid = str(current_user.id)
    if role in ["admin", "hr_manager", "hiring_manager"]:
        return
    if role == "recruiter":
        if str(interview.recruiter_id) == uid:
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access or modify another recruiter's interview."
        )
    if staff_only or str(interview.candidate_id) != uid:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access this interview session."
        )


@router.get(
    "/{interview_id}",
    response_model=InterviewResponse,
    summary="Get Interview Details",
    description="Requires ownership (candidate/recruiter) or Admin/HR/Hiring Manager role."
)
async def get_interview(
    interview_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    interview = await service.get_interview(db, interview_id)
    _verify_interview_access(interview, current_user)
    return interview


@router.post(
    "/{interview_id}/cancel",
    response_model=InterviewResponse,
    summary="Cancel Interview Session",
    description="Cancels an upcoming interview session, syncs application status, and notifies the other party."
)
async def cancel_interview(
    interview_id: str,
    payload: InterviewCancelRequest | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    interview = await service.get_interview(db, interview_id)
    _verify_interview_access(interview, current_user)
    return await service.cancel_interview(
        db=db,
        interview_id=interview_id,
        actor_user=current_user,
        reason=payload.reason if payload else None,
    )


@router.post(
    "/{interview_id}/decision",
    response_model=InterviewResponse,
    summary="Record Human Hiring Decision",
    description="Allows authorized recruiters, HR managers, or hiring managers to record a human review decision."
)
async def record_hiring_decision(
    interview_id: str,
    payload: InterviewDecisionRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_hiring_team),
):
    interview = await service.get_interview(db, interview_id)
    _verify_interview_access(interview, current_user, staff_only=True)
    return await service.record_hiring_decision(
        db=db,
        interview_id=interview_id,
        actor_user=current_user,
        decision=payload.decision,
        notes=payload.notes,
    )


@router.get(
    "/",
    summary="Get All Interviews",
    description="Requires Recruiter, HR Manager, Hiring Manager, or Admin role."
)
async def get_all_interviews(
    skip: int = Query(0, ge=0),
    limit: int = Query(10, ge=1),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_hiring_team),
):
    return await service.get_all_interviews(
        db,
        skip,
        limit,
    )


@router.put(
    "/{interview_id}",
    response_model=InterviewResponse,
    summary="Update Interview",
    description="Requires Recruiter or Admin role."
)
async def update_interview(
    interview_id: str,
    interview: InterviewUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter),
):
    existing = await service.get_interview(db, interview_id)
    _verify_interview_access(existing, current_user, staff_only=True)
    return await service.update_interview(
        db,
        interview_id,
        interview,
    )


@router.delete(
    "/{interview_id}",
    summary="Delete Interview",
    description="Requires Recruiter or Admin role."
)
async def delete_interview(
    interview_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter),
):
    existing = await service.get_interview(db, interview_id)
    _verify_interview_access(existing, current_user, staff_only=True)
    return await service.delete_interview(
        db,
        interview_id,
    )


@router.patch(
    "/{interview_id}/feedback",
    response_model=InterviewResponse,
    summary="Add Interview Feedback",
    description="Requires Recruiter or Admin role."
)
async def add_feedback(
    interview_id: str,
    feedback: InterviewFeedback,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_hiring_team),
):
    existing = await service.get_interview(db, interview_id)
    _verify_interview_access(existing, current_user, staff_only=True)
    return await service.add_feedback(
        db,
        interview_id,
        feedback,
    )


@router.get(
    "/candidate/{candidate_id}",
    summary="Get Candidate Interviews",
    description="Requires candidate ownership or recruiter/admin role."
)
async def get_candidate_interviews(
    candidate_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    role = (current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)).lower()
    if role == "candidate" and str(current_user.id) != str(candidate_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to view another candidate's interviews."
        )
    return await service.get_candidate_interviews(
        db,
        candidate_id,
    )


@router.get(
    "/recruiter/{recruiter_id}",
    summary="Get Recruiter Interviews",
    description="Requires Recruiter or Admin role."
)
async def get_recruiter_interviews(
    recruiter_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_hiring_team),
):
    user_role = (current_user.role or "").lower()
    if user_role in ["admin", "hr_manager", "hiring_manager"]:
        return await service.get_all_interviews(db, skip=0, limit=100)
    if user_role == "recruiter" and str(current_user.id) != str(recruiter_id):
        recruiter_id = str(current_user.id)
    return await service.get_recruiter_interviews(
        db,
        recruiter_id,
    )


@router.get(
    "/company/{company_id}",
    summary="Get Company Interviews",
    description="Requires Recruiter or Admin role."
)
async def get_company_interviews(
    company_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter),
):
    return await service.get_company_interviews(
        db,
        company_id,
    )


@router.post(
    "/{interview_id}/start",
    response_model=InterviewResponse,
    summary="Start Real-Time AI Interview",
    description="Requires candidate ownership or recruiter/admin role."
)
async def start_interview_session(
    interview_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    interview = await service.get_interview(db, interview_id)
    if current_user.role == "candidate" and str(interview.candidate_id) != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to start this candidate interview."
        )
    return await service.update_interview(
        db,
        interview_id,
        InterviewUpdate(interview_status=InterviewStatus.IN_PROGRESS)
    )


@router.post(
    "/{interview_id}/complete",
    response_model=InterviewResponse,
    summary="Complete AI Interview Session",
    description="Requires candidate ownership or recruiter/admin role."
)
async def complete_interview_session(
    interview_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    interview = await service.get_interview(db, interview_id)
    if current_user.role == "candidate" and str(interview.candidate_id) != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access this interview."
        )
    return await service.update_interview(
        db,
        interview_id,
        InterviewUpdate(interview_status=InterviewStatus.COMPLETED)
    )


@router.get(
    "/{interview_id}/transcript",
    response_model=InterviewTranscriptResponse,
    summary="Get Interview Transcript",
    description="Requires ownership (candidate/recruiter) or Admin/HR/Hiring Manager role."
)
async def get_interview_transcript(
    interview_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    interview = await service.get_interview(db, interview_id)
    _verify_interview_access(interview, current_user)
    return await service.get_interview_transcript(db, interview_id)


@router.get(
    "/{interview_id}/evaluation",
    response_model=InterviewEvaluationResponse | None,
    summary="Get AI Interview Evaluation",
    description="Requires Recruiter or Admin role."
)
async def get_interview_evaluation(
    interview_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_hiring_team),
):
    interview = await service.get_interview(db, interview_id)
    _verify_interview_access(interview, current_user, staff_only=True)
    return await service.get_interview_evaluation(db, interview_id)


@router.post(
    "/{interview_id}/events",
    response_model=InterviewEventResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Log Interview Proctoring Event",
    description="Logs a proctoring or monitoring event with hash-chained tamper protection."
)
async def log_interview_event(
    interview_id: str,
    event_data: InterviewEventCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    from app.services.proctoring_service import ProctoringService

    interview = await service.get_interview(db, interview_id)
    _verify_interview_access(interview, current_user)

    proctoring_svc = ProctoringService()
    return await proctoring_svc.record_event(
        db=db,
        interview=interview,
        event_type=event_data.event_type,
        confidence_score=event_data.confidence_score,
        duration=event_data.duration,
        description=event_data.description,
        metadata=event_data.event_metadata or event_data.metadata,
        occurred_at=event_data.occurred_at,
    )


@router.post(
    "/{interview_id}/events/{event_id}/appeal",
    response_model=InterviewEventResponse,
    summary="Submit Candidate Explanation / Appeal for Proctoring Event",
    description="Allows candidates to submit context or an appeal for a logged monitoring event."
)
async def appeal_interview_event(
    interview_id: str,
    event_id: str,
    appeal: InterviewEventAppealRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    from sqlalchemy import select
    from app.models.interview_event import InterviewEvent
    from app.services.notification_service import NotificationService

    interview = await service.get_interview(db, interview_id)
    _verify_interview_access(interview, current_user)

    evt_res = await db.execute(
        select(InterviewEvent).where(
            InterviewEvent.id == event_id,
            InterviewEvent.interview_id == interview.id,
        )
    )
    evt = evt_res.scalar_one_or_none()
    if not evt:
        raise HTTPException(status_code=404, detail="Proctoring event not found.")

    curr_proc = (evt.processing_status or "RECORDED").upper()
    if curr_proc in {"DISMISSED", "APPEAL_ACCEPTED"}:
        raise HTTPException(status_code=400, detail="This event has already been resolved or dismissed.")
    if curr_proc == "APPEALED":
        raise HTTPException(status_code=409, detail="An appeal for this event is already pending review.")

    evt.candidate_explanation = appeal.explanation
    evt.processing_status = "APPEALED"
    await db.commit()
    await db.refresh(evt)

    if interview.recruiter_id:
        try:
            await NotificationService().notify_user(
                db=db,
                user_id=str(interview.recruiter_id),
                title="Candidate Proctoring Appeal Submitted",
                message=f"Candidate submitted an explanation for event '{evt.event_type}'.",
                notification_type="PROCTORING_APPEAL",
                link=f"/recruiter/interviews/{interview.id}",
            )
        except Exception:
            pass

    return evt


@router.patch(
    "/{interview_id}/events/{event_id}/review",
    response_model=InterviewEventResponse,
    summary="Review Proctoring Event or Appeal",
    description="Allows hiring team to dismiss or confirm proctoring events during human review."
)
async def review_interview_event(
    interview_id: str,
    event_id: str,
    review: InterviewEventReviewRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_hiring_team),
):
    from sqlalchemy import select
    from app.models.interview_event import InterviewEvent
    from app.services.audit_log_service import AuditLogService
    from app.services.proctoring_service import ProctoringService

    interview = await service.get_interview(db, interview_id)
    _verify_interview_access(interview, current_user, staff_only=True)

    valid_statuses = {"DISMISSED", "CONFIRMED", "APPEAL_ACCEPTED", "APPEAL_REJECTED"}
    target_status = (review.processing_status or "").strip().upper()
    if target_status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Invalid review status. Allowed: {', '.join(sorted(valid_statuses))}")

    evt_res = await db.execute(
        select(InterviewEvent).where(
            InterviewEvent.id == event_id,
            InterviewEvent.interview_id == interview.id,
        )
    )
    evt = evt_res.scalar_one_or_none()
    if not evt:
        raise HTTPException(status_code=404, detail="Proctoring event not found.")

    evt.processing_status = target_status
    evt.reviewed_by = str(current_user.id)
    evt.review_notes = review.review_notes
    await db.flush()

    await ProctoringService().recompute_and_persist_score(db, interview)
    await db.refresh(evt)

    try:
        await AuditLogService().log_event(
            db=db,
            action=f"PROCTORING_EVENT_{target_status}",
            resource="InterviewEvent",
            user_id=str(current_user.id),
            user_email=current_user.email,
            details=f"Reviewed event {evt.id} on interview {interview.id}: {target_status}",
            status="SUCCESS",
        )
    except Exception:
        pass

    return evt


@router.get(
    "/{interview_id}/events",
    response_model=list[InterviewEventResponse],
    summary="Get Interview Proctoring Events",
    description="Retrieves all proctoring events for an interview. Requires Recruiter or Admin role."
)
async def get_interview_events(
    interview_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    interview = await service.get_interview(db, interview_id)
    _verify_interview_access(interview, current_user)
    return interview.events or []


# ==========================================================
# RECRUITER LIVE SHADOW MODE WEBSOCKET ENDPOINT
# ==========================================================

@router.websocket("/ws/{interview_id}/shadow")
async def recruiter_shadow_websocket(
    websocket: WebSocket,
    interview_id: str,
    token: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """
    Read-Only Recruiter Shadow Mode WebSocket stream.
    Allows recruiters to silently observe active AI interview turn updates in real time.
    """
    await websocket.accept()
    if not token:
        await websocket.send_json({"event": "error", "message": "Authentication token missing"})
        await websocket.close(code=4001)
        return

    payload = decode_token(token)
    role_val = str(payload.get("role", "")).lower() if payload else ""
    if not payload or payload.get("type") != "access" or role_val not in ["recruiter", "hr_manager", "hiring_manager", "admin"]:
        await websocket.send_json({"event": "error", "message": "Requires authorized hiring team access token for Shadow Mode"})
        await websocket.close(code=4003)
        return

    interview = await service.get_interview(db, interview_id)
    if not interview:
        await websocket.send_json({"event": "error", "message": "Interview session not found"})
        await websocket.close(code=4004)
        return

    if role_val == "recruiter" and str(interview.recruiter_id or "").lower() != str(payload.get("sub") or "").lower():
        await websocket.send_json({"event": "error", "message": "Access denied: interview belongs to another recruiter."})
        await websocket.close(code=4003)
        return

    await websocket.send_json({
        "event": "shadow_connected",
        "interview_id": interview_id,
        "mode": "read_only",
        "message": f"Connected to live shadow stream for interview {interview_id}"
    })

    try:
        while True:
            data = await websocket.receive_json()
            if data.get("event") == "ping":
                await websocket.send_json({"event": "pong"})
    except Exception:
        pass



# ==========================================================
# WEBSOCKET REAL-TIME INTERVIEW ENDPOINT
# ==========================================================

from fastapi import WebSocket, WebSocketDisconnect
from app.core.security import decode_token
from app.services.interview_session_manager import InterviewSessionManager

@router.websocket("/ws/{interview_id}")
async def interview_websocket_endpoint(
    websocket: WebSocket,
    interview_id: str,
    token: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    await websocket.accept()

    # 1. Authenticate Token
    if not token:
        await websocket.send_json({"event": "error", "message": "Authentication token missing"})
        await websocket.close(code=4001)
        return

    payload = decode_token(token)
    if not payload or payload.get("type") != "access":
        await websocket.send_json({"event": "error", "message": "Invalid or expired access token"})
        await websocket.close(code=4001)
        return

    user_id = payload.get("sub")

    # 2. Load Interview & Verify Ownership
    interview = await service.get_interview(db, interview_id)
    if not interview:
        await websocket.send_json({"event": "error", "message": "Interview session not found"})
        await websocket.close(code=4004)
        return

    user_role = str(payload.get("role", "candidate")).lower()
    candidate_id_str = str(interview.candidate_id) if interview.candidate_id else ""
    user_id_str = str(user_id) if user_id else ""

    # Strictly enforce candidate/recruiter ownership before starting WebSocket session
    if user_role == "candidate":
        if not candidate_id_str or candidate_id_str.lower() != user_id_str.lower():
            await websocket.send_json({"event": "error", "message": "Access denied: you are not assigned to this interview."})
            await websocket.close(code=4003)
            return
    elif user_role == "recruiter":
        if str(interview.recruiter_id or "").lower() != user_id_str.lower():
            await websocket.send_json({"event": "error", "message": "Access denied: interview belongs to another recruiter."})
            await websocket.close(code=4003)
            return
    elif user_role not in ["admin", "hr_manager", "hiring_manager"]:
        await websocket.send_json({"event": "error", "message": "Unauthorized role for interview session."})
        await websocket.close(code=4003)
        return

    # 2b. Check candidate has at least one resume before starting
    if user_role == "candidate":
        try:
            from sqlalchemy import select, func
            from app.models.resume import Resume
            resume_count_result = await db.execute(
                select(func.count()).select_from(Resume).where(
                    Resume.candidate_id == user_id_str
                )
            )
            resume_count = resume_count_result.scalar_one()
            if resume_count == 0:
                await websocket.send_json({
                    "event": "error",
                    "message": "Please upload a resume before starting the interview."
                })
                await websocket.close(code=4005)
                return
        except Exception as resume_check_err:
            logger.warning(f"Resume check failed, allowing interview: {resume_check_err}")

    # 3. Initialize Session Manager
    try:
        session_mgr = InterviewSessionManager(db=db, interview=interview, websocket=websocket)
        session_info = await session_mgr.initialize_session()
    except Exception as init_err:
        logger.error(f"Failed to initialize interview session {interview_id}: {init_err}", exc_info=True)
        try:
            await websocket.send_json({
                "event": "error",
                "message": f"Failed to initialize interview session: {str(init_err)}"
            })
            await websocket.close(code=1011)
        except Exception:
            pass
        return

    await websocket.send_json({
        "event": "interview_started",
        "session_info": session_info
    })



    # 4. Main Event Loop
    try:
        while True:
            data = await websocket.receive_json()
            event_type = data.get("event")

            if event_type == "start_interview":
                res = await session_mgr.handle_start_interview()
                await websocket.send_json(res)

            elif event_type == "audio_chunk":
                audio_b64 = data.get("audio_base64")
                question_id = data.get("question_id")
                client_transcript = data.get("client_transcript")
                await websocket.send_json({"event": "processing", "message": "Transcribing candidate answer..."})
                res = await session_mgr.process_candidate_audio_chunk(audio_b64, question_id, client_transcript)
                await websocket.send_json(res)

            elif event_type == "run_code":
                code_str = data.get("code", "")
                lang_str = data.get("language", "python")
                from app.services.code_sandbox_service import code_sandbox_service
                sandbox_res = await code_sandbox_service.execute_code(code=code_str, language=lang_str)
                await websocket.send_json({
                    "event": "code_result",
                    "result": sandbox_res
                })

            elif event_type == "end_interview":
                res = await session_mgr.handle_end_interview()
                await websocket.send_json(res)
                break

            elif event_type == "ping":
                await websocket.send_json({"event": "pong"})

            else:
                await websocket.send_json({"event": "error", "message": f"Unknown event type: {event_type}"})

    except WebSocketDisconnect:
        logger.info(f"WebSocket client disconnected for interview {interview_id}")
    except Exception as e:
        logger.error(f"WebSocket session error: {e}")
        try:
            await websocket.send_json({"event": "error", "message": f"Server error: {str(e)}"})
        except Exception:
            pass


@router.post(
    "/{interview_id}/run-code",
    summary="Execute Candidate Sandbox Code",
    description="Executes code snippet in containerized sandbox during technical interviews."
)
async def run_interview_code(
    interview_id: str,
    payload: dict,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    interview = await service.get_interview(db, interview_id)
    _verify_interview_access(interview, current_user)
    code_str = payload.get("code", "")
    lang_str = payload.get("language", "python")
    from app.services.code_sandbox_service import code_sandbox_service
    result = await code_sandbox_service.execute_code(code=code_str, language=lang_str)
    return {"status": "success", "result": result}

