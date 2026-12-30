"""
app/database/session.py
────────────────────────
SQLAlchemy 2.0 async engine and session factory.

Provides
--------
- async_engine  – the single engine instance for the application
- AsyncSessionLocal – async session factory
- get_session() – database session helper
- check_database_connection() – DB health check
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from collections.abc import AsyncGenerator

from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import NullPool

from app.core.config import get_settings


settings = get_settings()
logger = logging.getLogger(__name__)


# ─────────────────────────────────────────
# Database Engine
# ─────────────────────────────────────────

async_engine = create_async_engine(
    settings.DATABASE_URL,
    echo=settings.DATABASE_ECHO,

    # Disable connection pooling for development/testing
    # Avoids aiomysql stale event-loop connection issues
    poolclass=NullPool,

    future=True,
)

# Backward-compatibility alias
engine = async_engine



# ─────────────────────────────────────────
# Session Factory
# ─────────────────────────────────────────

AsyncSessionLocal = async_sessionmaker(
    bind=async_engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
    autocommit=False,
)


# ─────────────────────────────────────────
# Database Session Context Manager
# ─────────────────────────────────────────

@asynccontextmanager
async def get_session() -> AsyncGenerator[AsyncSession, None]:
    """
    Used for background tasks/scripts.
    """

    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()

        except Exception:
            await session.rollback()
            raise

        finally:
            await session.close()


# ─────────────────────────────────────────
# FastAPI Dependency
# ─────────────────────────────────────────

async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """
    Database dependency for FastAPI routes.
    """

    async with AsyncSessionLocal() as session:
        try:
            yield session

        finally:
            await session.close()


# ─────────────────────────────────────────
# Database Connection Check
# ─────────────────────────────────────────

async def check_database_connection() -> bool:
    """
    Verify MySQL connection.
    """

    try:
        async with AsyncSessionLocal() as session:

            await session.execute(
                text("SELECT 1")
            )

        logger.info(
            "Database connection verified successfully."
        )

        return True

    except Exception as exc:

        logger.error(
            "Database connection failed: %s",
            exc
        )

        return False


# ─────────────────────────────────────────
# Shutdown
# ─────────────────────────────────────────

async def close_database_connections() -> None:
    """
    Close database connections.
    """

    await async_engine.dispose()

    logger.info(
        "Database connections closed."
    )