"""
AI Recruitment Platform
FastAPI Application Entry Point
"""

# Reload trigger update 2
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.core.config import get_settings
from app.database.session import (
    check_database_connection,
    close_database_connections,
)

from app.middleware.logging import RequestLoggingMiddleware
from app.api.v1.router import v1_router
from app.middleware.exception_handler import register_exception_handlers
from app.core.logging import setup_logging





# Load settings
settings = get_settings()
setup_logging(
    level=settings.LOG_LEVEL,
    log_file=settings.LOG_FILE
)


# Logger
logger = logging.getLogger(__name__)


# ==============================
# Application Lifecycle
# ==============================

@asynccontextmanager
async def lifespan(app: FastAPI):

    # Startup
    logger.info("Starting AI Recruitment Platform")

    db_status = await check_database_connection()

    if db_status:
        logger.info("Database connected successfully")
        try:
            from sqlalchemy import text
            from app.database.session import engine
            from app.database.base import Base
            import app.models  # Ensure all models are registered
            async with engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
                # Safely ensure new columns exist in MySQL tables
                columns_to_add = [
                    ("interviews", "started_at", "DATETIME NULL"),
                    ("interviews", "completed_at", "DATETIME NULL"),
                    ("interviews", "duration", "INT DEFAULT 0 NULL"),
                    ("interviews", "current_question", "INT DEFAULT 0 NULL"),
                    ("interviews", "total_questions", "INT DEFAULT 6 NULL"),
                    ("interviews", "invited_at", "DATETIME NULL"),
                    ("interviews", "responded_at", "DATETIME NULL"),
                    ("interviews", "expires_at", "DATETIME NULL"),
                    ("interviews", "timezone", "VARCHAR(64) DEFAULT 'UTC' NOT NULL"),
                    ("interviews", "screen_share_required", "TINYINT(1) DEFAULT 0 NOT NULL"),
                    ("interviews", "candidate_notes", "TEXT NULL"),
                    ("interview_events", "candidate_id", "VARCHAR(36) NULL"),
                    ("interview_events", "confidence_score", "FLOAT NULL"),
                    ("interview_events", "processing_status", "VARCHAR(30) DEFAULT 'RECORDED' NOT NULL"),
                    ("interview_events", "candidate_explanation", "TEXT NULL"),
                    ("interview_events", "reviewed_by", "VARCHAR(36) NULL"),
                    ("interview_events", "review_notes", "TEXT NULL"),
                    ("user_settings", "onboarding_state", "JSON NULL"),
                ]
                for table, col, col_type in columns_to_add:
                    try:
                        await conn.execute(text(f"ALTER TABLE `{table}` ADD COLUMN `{col}` {col_type};"))
                    except Exception:
                        pass
            logger.info("Database tables initialized successfully")
            from app.database.seed import seed_default_users
            await seed_default_users()
        except Exception as e:
            logger.warning(f"Database table initialization warning: {e}")
    else:
        logger.error("Database connection failed")

    yield

    # Shutdown
    logger.info("Closing application")
    await close_database_connections()


# ==============================
# Create FastAPI App
# ==============================

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    debug=settings.DEBUG,
    lifespan=lifespan,
)

register_exception_handlers(app)


# ==============================
# Middleware Configuration
# ==============================

class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("X-XSS-Protection", "1; mode=block")
        return response


app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=settings.TRUSTED_HOSTS if settings.ENVIRONMENT == "production" else ["*"]
)
app.add_middleware(
    RequestLoggingMiddleware
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=settings.ALLOW_CREDENTIALS,
    allow_methods=settings.ALLOWED_METHODS,
    allow_headers=settings.ALLOWED_HEADERS,
)

# ==============================
# Basic Route
# ==============================

@app.get("/")
async def root():

    return {
        "message": "AI Recruitment Platform API is running",
        "version": settings.VERSION
    }

app.include_router(
    v1_router,
    prefix=settings.API_PREFIX
)