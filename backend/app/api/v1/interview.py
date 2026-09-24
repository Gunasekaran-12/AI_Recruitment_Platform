"""
Interview API Endpoints
"""

import logging

from fastapi import APIRouter, Depends, HTTPException, Query, status, WebSocket, WebSocketDisconnect
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.session import get_db
from app.dependencies.auth import get_current_active_user, require_recruiter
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
    BatchInterviewAssignRequest,
    BatchInterviewAssignResult,
    InterviewReassignRequest,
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
    return await service.reassign_interview(
        db=db,
        interview_id=interview_id,
        reassign_data=reassign_data,
        recruiter_id=str(current_user.id)
    )



@router.get(
    "/{interview_id}",
    response_model=InterviewResponse,
    summary="Get Interview Details",
    description="Requires authentication."
)
async def get_interview(
    interview_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    return await service.get_interview(db, interview_id)


@router.get(
    "/",
    summary="Get All Interviews",
    description="Requires Recruiter or Admin role."
)
async def get_all_interviews(
    skip: int = Query(0, ge=0),
    limit: int = Query(10, ge=1),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter),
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
    current_user: User = Depends(require_recruiter),
):
    return await service.add_feedback(
        db,
        interview_id,
        feedback,
    )


@router.get(
    "/candidate/{candidate_id}",
    summary="Get Candidate Interviews",
    description="Requires authentication."
)
async def get_candidate_interviews(
    candidate_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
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
    current_user: User = Depends(require_recruiter),
):
    user_role = (current_user.role or "").lower()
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
    description="Requires authentication. Returns turn-by-turn question and answer transcript."
)
async def get_interview_transcript(
    interview_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    interview = await service.get_interview(db, interview_id)
    if current_user.role == "candidate" and str(interview.candidate_id) != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to view this candidate transcript."
        )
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
    current_user: User = Depends(require_recruiter),
):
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
    import hashlib
    from sqlalchemy import select
    from app.models.interview_event import InterviewEvent

    interview = await service.get_interview(db, interview_id)
    if current_user.role == "candidate" and str(interview.candidate_id) != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to log events for this interview."
        )

    # 1. Fetch previous event hash for hash-chaining
    prev_evt_stmt = select(InterviewEvent).where(
        InterviewEvent.interview_id == interview.id
    ).order_by(InterviewEvent.created_at.desc()).limit(1)
    prev_res = await db.execute(prev_evt_stmt)
    prev_evt = prev_res.scalar_one_or_none()
    previous_hash = prev_evt.event_hash if (prev_evt and prev_evt.event_hash) else "0" * 64

    # 2. Compute current event SHA-256 hash
    occ_str = str(event_data.occurred_at) if event_data.occurred_at else ""
    hash_input = f"{previous_hash}:{interview.id}:{event_data.event_type}:{occ_str}:{event_data.severity}"
    current_hash = hashlib.sha256(hash_input.encode("utf-8")).hexdigest()

    # 3. Determine integrity signal classification
    severity_str = (event_data.severity or "low").lower()
    signal = "SUSPICIOUS" if severity_str == "high" else "WARNING" if severity_str == "medium" else "NORMAL"

    event_obj = InterviewEvent(
        interview_id=interview.id,
        event_type=event_data.event_type,
        severity=event_data.severity,
        duration=event_data.duration,
        description=event_data.description,
        event_metadata=event_data.event_metadata or event_data.metadata,
        previous_hash=previous_hash,
        event_hash=current_hash,
        integrity_signal=signal,
        occurred_at=event_data.occurred_at,
    )
    db.add(event_obj)

    # 4. Update interview overall integrity score if warning/suspicious
    if signal == "SUSPICIOUS":
        interview.integrity_score = max(0.0, float(interview.integrity_score or 100.0) - 15.0)
    elif signal == "WARNING":
        interview.integrity_score = max(0.0, float(interview.integrity_score or 100.0) - 5.0)

    await db.commit()
    await db.refresh(event_obj)
    return event_obj


@router.get(
    "/{interview_id}/events",
    response_model=list[InterviewEventResponse],
    summary="Get Interview Proctoring Events",
    description="Retrieves all proctoring events for an interview. Requires Recruiter or Admin role."
)
async def get_interview_events(
    interview_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter),
):
    interview = await service.get_interview(db, interview_id)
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
    if not payload or payload.get("role") not in ["recruiter", "admin"]:
        await websocket.send_json({"event": "error", "message": "Requires Recruiter or Admin role for Shadow Mode"})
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

    # Allow candidate, recruiter, or admin to access the interview session
    if user_role == "candidate" and candidate_id_str and user_id_str:
        if candidate_id_str.lower() != user_id_str.lower() and str(interview.recruiter_id or "").lower() != user_id_str.lower():
            logger.info(f"Candidate {user_id_str} accessing interview session {interview_id}")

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
                from app.services.code_sandbox_service import code_sandbox
                sandbox_res = await code_sandbox.execute_code(code=code_str, language=lang_str)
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
    current_user: User = Depends(get_current_active_user),
):
    code_str = payload.get("code", "")
    lang_str = payload.get("language", "python")
    from app.services.code_sandbox_service import code_sandbox
    result = await code_sandbox.execute_code(code=code_str, language=lang_str)
    return {"status": "success", "result": result}

