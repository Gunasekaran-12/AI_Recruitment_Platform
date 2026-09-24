"""
app/database/init_db.py
────────────────────────
Database initialisation helpers.

run_migrations() – programmatic Alembic upgrade (used in tests / CI)
create_tables()  – direct metadata.create_all (dev convenience only)

Do NOT use create_tables() in production; always use Alembic migrations.
"""

from __future__ import annotations

import logging

# pyrefly: ignore [missing-import]
from sqlalchemy import text

from app.database.base import Base
from app.database.session import async_engine

logger = logging.getLogger(__name__)


async def create_tables() -> None:
    """
    Create all tables defined in the ORM metadata.

    **Development / testing only.**
    In production, always run ``alembic upgrade head``.
    """
    logger.warning(
        "create_tables() is for development only. "
        "Use Alembic migrations in production."
    )
    async with async_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    logger.info("All ORM tables created (or already exist).")


async def drop_tables() -> None:
    """
    Drop all tables.  USE WITH EXTREME CAUTION.

    Intended only for test teardown.
    """
    logger.warning("drop_tables() called – all data will be lost!")
    async with async_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    logger.info("All ORM tables dropped.")


async def verify_database_schema() -> dict[str, list[str]]:
    """
    Return the names of all tables currently present in the database.

    Useful for post-migration verification in health checks or CI.
    """
    async with async_engine.connect() as conn:
        result = await conn.execute(
            text(
                """
                SELECT table_name
                FROM information_schema.tables
                WHERE table_schema = 'public'
                ORDER BY table_name
                """
            )
        )
        tables = [row[0] for row in result.fetchall()]
    return {"tables": tables}
