import asyncio
import sys
import os

sys.path.insert(0, os.path.abspath("backend"))

from app.database.session import check_database_connection, AsyncSessionLocal
from app.services.auth_service import AuthService
from app.schemas.auth import LoginRequest

async def main():
    print("Testing MySQL connection...")
    db_ok = await check_database_connection()
    print(f"Database OK: {db_ok}")
    if not db_ok:
        print("ERROR: Database connection failed!")
        return

    async with AsyncSessionLocal() as db:
        print("Testing authentication for hari@gmail.com...")
        auth_svc = AuthService()
        try:
            res = await auth_svc.login(db, LoginRequest(email="hari@gmail.com", password="password123"))
            print("LOGIN SUCCESS!")
            print(f"Token: {res.access_token[:20]}...")
            print(f"User: {res.user.email} (Role: {res.user.role})")
        except Exception as e:
            print(f"LOGIN ERROR: {e}")

if __name__ == "__main__":
    asyncio.run(main())
