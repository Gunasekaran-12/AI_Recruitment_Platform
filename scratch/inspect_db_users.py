import asyncio
import sys
import os

sys.path.insert(0, os.path.abspath("backend"))

from app.database.session import AsyncSessionLocal
from sqlalchemy import select
from app.models.user import User
from app.models.company import Company
from app.models.candidate_profile import CandidateProfile

async def main():
    async with AsyncSessionLocal() as db:
        res = await db.execute(select(User).order_by(User.role, User.created_at))
        users = list(res.scalars().all())
        
        print("\n=======================================================")
        print("         MYSQL PLATFORM USERS INSPECTION REPORT        ")
        print("=======================================================\n")
        
        by_role = {}
        for u in users:
            role_str = u.role.value if hasattr(u.role, "value") else str(u.role)
            by_role.setdefault(role_str, []).append(u)
            
        for role, u_list in by_role.items():
            print(f"--- ROLE: {role.upper()} ({len(u_list)} accounts) ---")
            for u in u_list:
                status_str = "ACTIVE" if u.is_active else "SUSPENDED"
                print(f"  • ID: {u.id}")
                print(f"    Name: {u.first_name} {u.last_name}")
                print(f"    Email: {u.email}")
                print(f"    Status: {status_str}")
                print(f"    Created: {u.created_at}")
                print()
                
        # Check Companies
        comp_res = await db.execute(select(Company))
        companies = list(comp_res.scalars().all())
        print(f"--- COMPANIES ({len(companies)}) ---")
        for c in companies:
            print(f"  • Company ID: {c.id} | Name: {c.name} | User ID: {c.user_id}")
        print()

        # Check Candidate Profiles
        prof_res = await db.execute(select(CandidateProfile))
        profiles = list(prof_res.scalars().all())
        print(f"--- CANDIDATE PROFILES ({len(profiles)}) ---")
        for p in profiles:
            print(f"  • Profile ID: {p.id} | User ID: {p.user_id} | Availability: {p.availability_status}")
        print()

if __name__ == "__main__":
    asyncio.run(main())
