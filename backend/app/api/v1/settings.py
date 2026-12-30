"""
Settings API Routes

Provides endpoints for getting and updating user settings, fetching login history,
active sessions, and real-time settings WebSocket connection.
"""

import json
import logging
from typing import Any

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.session import get_db, AsyncSessionLocal
from app.dependencies.auth import get_current_active_user
from app.models.user import User
from app.schemas.settings import (
    UserSettingsResponse,
    UserSettingsUpdate,
)
from app.services.settings_service import SettingsService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/settings", tags=["User Settings"])
settings_service = SettingsService()


# ==========================================================
# WebSocket Connection Manager for Real-Time Settings Sync
# ==========================================================

class ConnectionManager:
    def __init__(self):
        # Map user_id to list of connected active WebSockets
        self.active_connections: dict[str, list[WebSocket]] = {}

    async def connect(self, user_id: str, websocket: WebSocket):
        await websocket.accept()
        if user_id not in self.active_connections:
            self.active_connections[user_id] = []
        self.active_connections[user_id].append(websocket)
        logger.info(f"WebSocket connected for user {user_id}")

    def disconnect(self, user_id: str, websocket: WebSocket):
        if user_id in self.active_connections:
            if websocket in self.active_connections[user_id]:
                self.active_connections[user_id].remove(websocket)
            if not self.active_connections[user_id]:
                del self.active_connections[user_id]
        logger.info(f"WebSocket disconnected for user {user_id}")

    async def broadcast_to_user(self, user_id: str, data: dict[str, Any]):
        if user_id in self.active_connections:
            message = json.dumps(data)
            for ws in self.active_connections[user_id]:
                try:
                    await ws.send_text(message)
                except Exception as e:
                    logger.error(f"Error broadcasting to WebSocket: {e}")


manager = ConnectionManager()


# ==========================================================
# HTTP Endpoints
# ==========================================================

@router.get(
    "/me",
    response_model=UserSettingsResponse,
    status_code=status.HTTP_200_OK,
    summary="Get My Settings",
    description="Retrieves current user's settings (notifications, appearance, privacy, etc.)."
)
async def get_my_settings(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> UserSettingsResponse:
    settings_obj = await settings_service.get_or_create_settings(db, str(current_user.id))
    return UserSettingsResponse.model_validate(settings_obj)


@router.put(
    "/me",
    response_model=UserSettingsResponse,
    status_code=status.HTTP_200_OK,
    summary="Update My Settings",
    description="Updates user settings and broadcasts the change in real-time."
)
async def update_my_settings(
    data: UserSettingsUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> UserSettingsResponse:
    updated = await settings_service.update_settings(db, str(current_user.id), data)
    resp = UserSettingsResponse.model_validate(updated)

    # Broadcast real-time update via WebSocket
    await manager.broadcast_to_user(str(current_user.id), {
        "event": "settings_updated",
        "settings": resp.model_dump(mode="json")
    })

    return resp


@router.get(
    "/login-history",
    status_code=status.HTTP_200_OK,
    summary="Get Recent Login History",
    description="Retrieves sign-in activity history for current user."
)
async def get_login_history(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> list[dict[str, Any]]:
    return await settings_service.get_login_history(db, str(current_user.id))


@router.get(
    "/active-sessions",
    status_code=status.HTTP_200_OK,
    summary="Get Active User Sessions",
    description="Retrieves active signed-in devices/sessions for current user."
)
async def get_active_sessions(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> list[dict[str, Any]]:
    return await settings_service.get_active_sessions(db, str(current_user.id))


@router.delete(
    "/active-sessions/{session_id}",
    status_code=status.HTTP_200_OK,
    summary="Revoke Active Session",
    description="Revokes a real active refresh session for the current user."
)
async def revoke_active_session(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> dict[str, str]:
    revoked = await settings_service.revoke_session(db, str(current_user.id), session_id=session_id)
    if revoked == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active session not found or already revoked."
        )
    return {"status": "success", "message": f"Session {session_id} revoked successfully."}


# ==========================================================
# Real-Time WebSocket Endpoint
# ==========================================================

@router.websocket("/ws")
async def settings_websocket(
    websocket: WebSocket,
    user_id: str | None = None,
    token: str | None = None,
):
    from app.core.security import decode_token

    if not token:
        await websocket.close(code=4001)
        return
    payload = decode_token(token)
    if not payload or payload.get("type") != "access":
        await websocket.close(code=4001)
        return
    token_user_id = str(payload.get("sub") or "")
    if user_id and str(user_id) != token_user_id and str(payload.get("role", "")).lower() != "admin":
        await websocket.close(code=4003)
        return

    target_id = token_user_id or user_id
    if not target_id:
        await websocket.close(code=4001)
        return

    await manager.connect(target_id, websocket)

    try:
        while True:
            data_str = await websocket.receive_text()
            try:
                payload = json.loads(data_str)
                action = payload.get("action")

                if action == "ping":
                    await websocket.send_text(json.dumps({"event": "pong"}))

                elif action == "update_settings" and target_id != "anonymous":
                    update_data = payload.get("data", {})
                    async with AsyncSessionLocal() as db:
                        schema = UserSettingsUpdate(**update_data)
                        updated = await settings_service.update_settings(db, target_id, schema)
                        resp = UserSettingsResponse.model_validate(updated)
                        await manager.broadcast_to_user(target_id, {
                            "event": "settings_updated",
                            "settings": resp.model_dump(mode="json")
                        })
            except Exception as ex:
                logger.error(f"WebSocket message handling error: {ex}")

    except WebSocketDisconnect:
        manager.disconnect(target_id, websocket)
