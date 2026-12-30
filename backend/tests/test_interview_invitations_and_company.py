import pytest
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.database.session import AsyncSessionLocal
from app.models.user import User, UserRole
from app.core.security import hash_password
from sqlalchemy import select
import uuid

@pytest.mark.asyncio
async def test_interview_invitation_lifecycle_and_company():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Login as recruiter
        rec_login = await client.post("/api/v1/auth/login", json={
            "email": "karthick@gmail.com",
            "password": "password123"
        })
        assert rec_login.status_code == 200
        rec_token = rec_login.json()["access_token"]
        rec_headers = {"Authorization": f"Bearer {rec_token}"}

        # 2. Login as candidate
        cand_login = await client.post("/api/v1/auth/login", json={
            "email": "guna@gmail.com",
            "password": "password123"
        })
        assert cand_login.status_code == 200
        cand_token = cand_login.json()["access_token"]
        cand_headers = {"Authorization": f"Bearer {cand_token}"}
        candidate_id = cand_login.json()["user"]["id"]

        # 3. Test GET /companies/me as recruiter
        comp_res = await client.get("/api/v1/companies/me", headers=rec_headers)
        assert comp_res.status_code == 200

        # 4. Fetch a job to invite candidate to
        jobs_res = await client.get("/api/v1/jobs?size=1", headers=rec_headers)
        assert jobs_res.status_code == 200
        jobs_items = jobs_res.json()["items"]
        if jobs_items:
            job_id = jobs_items[0]["id"]

            # 5. Invite candidate to interview (unique non-colliding timestamp)
            from datetime import datetime, timedelta, timezone
            import random
            unique_dt = (datetime(2028, 1, 1, 10, 0, tzinfo=timezone.utc) + timedelta(days=random.randint(1, 300), hours=random.randint(1, 12))).strftime("%Y-%m-%dT%H:%M:%SZ")
            invite_res = await client.post("/api/v1/interview/invite", headers=rec_headers, json={
                "candidate_id": candidate_id,
                "job_id": job_id,
                "scheduled_date": unique_dt,
                "interview_round": "TECHNICAL",
                "message": "We were impressed by your resume and would like to invite you for an AI interview."
            })
            assert invite_res.status_code in [200, 201]
            interview_data = invite_res.json()
            assert interview_data["interview_status"] == "INVITED"
            interview_id = interview_data["id"]

            # 6. Candidate responds by ACCEPTING
            resp_res = await client.post(
                f"/api/v1/interview/{interview_id}/respond-invitation",
                headers=cand_headers,
                json={
                    "action": "ACCEPT",
                    "notes": "Thank you! I look forward to the interview."
                }
            )
            assert resp_res.status_code == 200
            updated_interview = resp_res.json()
            assert updated_interview["interview_status"] == "SCHEDULED"

            # 7. Candidate checks /interview/my
            my_res = await client.get("/api/v1/interview/my", headers=cand_headers)
            assert my_res.status_code == 200
            assert any(item["id"] == interview_id for item in my_res.json())

