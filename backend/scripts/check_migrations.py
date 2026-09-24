#!/usr/bin/env python3
"""
CI Migration Gate Script
Verifies that the target database schema matches the latest Alembic head.
Exits with 0 if synced, 1 if drift detected.
"""

import sys
from alembic.config import Config
from alembic.script import ScriptDirectory
from alembic.runtime.migration import MigrationContext
from sqlalchemy import create_engine
from app.core.config import get_settings

def check_migrations():
    settings = get_settings()
    # Convert async db url to sync for alembic check if needed
    db_url = settings.DATABASE_URL.replace("mysql+aiomysql://", "mysql+pymysql://")
    
    config = Config("alembic.ini")
    script_dir = ScriptDirectory.from_config(config)
    heads = script_dir.get_heads()

    engine = create_engine(db_url)
    with engine.connect() as conn:
        context = MigrationContext.configure(conn)
        current_rev = context.get_current_revision()

    print(f"Current DB Revision: {current_rev}")
    print(f"Target Alembic Heads: {heads}")

    if not current_rev or current_rev not in heads:
        print("ERROR: Alembic migration drift detected! Run 'alembic upgrade head'.")
        sys.exit(1)
    
    print("SUCCESS: Alembic migrations are in sync with database.")
    sys.exit(0)

if __name__ == "__main__":
    check_migrations()
