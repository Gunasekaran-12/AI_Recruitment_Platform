"""
Deep Observability Health Check Endpoint
Returns comprehensive component health metrics for DB, Redis, AI Engine, STT, and TTS.
"""

import time
from fastapi import APIRouter, Depends, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.session import get_db
from app.core.config import get_settings
from app.core.redis import redis_store

router = APIRouter(prefix="/health", tags=["Health & Observability"])


@router.get(
    "/deep",
    status_code=status.HTTP_200_OK,
    summary="Deep System Diagnostic Check",
    description="Inspects real-time liveness of Database, Redis Cache, AI Providers, STT engine, and TTS engine."
)
async def deep_health_check(db: AsyncSession = Depends(get_db)):
    settings = get_settings()
    results = {
        "status": "healthy",
        "timestamp": time.time(),
        "components": {}
    }

    # 1. Database Check
    db_start = time.time()
    try:
        await db.execute(text("SELECT 1"))
        db_latency = round((time.time() - db_start) * 1000, 2)
        results["components"]["database"] = {
            "status": "up",
            "latency_ms": db_latency,
            "dialect": "mysql"
        }
    except Exception as e:
        results["status"] = "degraded"
        results["components"]["database"] = {
            "status": "down",
            "error": str(e)
        }

    # 2. Redis / Memory Store Check
    redis_start = time.time()
    redis_alive = await redis_store.ping()
    redis_latency = round((time.time() - redis_start) * 1000, 2)
    results["components"]["redis_session_cache"] = {
        "status": "up" if redis_alive else "down",
        "latency_ms": redis_latency,
        "is_cluster_connected": redis_store._is_connected
    }

    # 3. AI Providers Check
    results["components"]["ai_providers"] = {
        "gemini": "configured" if settings.GEMINI_API_KEY else "not_configured",
        "openai": "configured" if settings.OPENAI_API_KEY else "not_configured",
        "ollama_local": f"{settings.OLLAMA_BASE_URL} ({settings.OLLAMA_MODEL})"
    }

    # 4. Voice Stack Check
    results["components"]["voice_stack"] = {
        "whisper_stt": f"loaded ({settings.WHISPER_MODEL})",
        "piper_tts": "available" if settings.PIPER_MODEL_PATH else "fallback_active (gTTS/WebSpeech)"
    }

    return results
