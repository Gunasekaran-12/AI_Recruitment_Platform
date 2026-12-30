import uuid
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.main import app
from app.database.session import AsyncSessionLocal
from app.models.user import User, UserRole
from app.core.security import hash_password


@pytest.mark.asyncio
async def test_stage2_hr_hiring_manager_and_state_machine():
    transport = ASGITransport(app=app)
    uid = uuid.uuid4().hex[:8]
    pwd = "Password123!"

    hr_email = f"s2_hr_{uid}@example.com"
    hm_email = f"s2_hm_{uid}@example.com"
    rec_email = f"s2_rec_{uid}@example.com"
    cand_email = f"s2_cand_{uid}@example.com"

    # Provision HR Manager and Hiring Manager directly via seeded admin / DB
    async with AsyncSessionLocal() as db:
        for em, fn, rl in [
            (hr_email, "HR", UserRole.HR_MANAGER.value),
            (hm_email, "HM", UserRole.HIRING_MANAGER.value),
        ]:
            db.add(User(
                email=em,
                hashed_password=hash_password(pwd),
                first_name=fn,
                last_name="Test",
                role=rl,
                is_active=True,
                is_verified=True,
            ))
        await db.commit()

    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        # Register Recruiter & Candidate publicly
        assert (await client.post("/api/v1/users", json={
            "email": rec_email, "password": pwd, "first_name": "Rec", "last_name": "Two", "role": "recruiter"
        })).status_code == 201
        assert (await client.post("/api/v1/users", json={
            "email": cand_email, "password": pwd, "first_name": "Cand", "last_name": "Two", "role": "candidate"
        })).status_code == 201

        hr_tok = (await client.post("/api/v1/auth/login", json={"email": hr_email, "password": pwd})).json()["access_token"]
        hm_tok = (await client.post("/api/v1/auth/login", json={"email": hm_email, "password": pwd})).json()["access_token"]
        rec_tok = (await client.post("/api/v1/auth/login", json={"email": rec_email, "password": pwd})).json()["access_token"]
        cand_login = (await client.post("/api/v1/auth/login", json={"email": cand_email, "password": pwd})).json()
        cand_tok = cand_login["access_token"]
        cand_id = cand_login["user"]["id"]

        hr_h = {"Authorization": f"Bearer {hr_tok}"}
        hm_h = {"Authorization": f"Bearer {hm_tok}"}
        rec_h = {"Authorization": f"Bearer {rec_tok}"}
        cand_h = {"Authorization": f"Bearer {cand_tok}"}

        # Hiring Manager cannot create companies (Recruiter/HR/Admin only)
        assert (await client.post("/api/v1/companies", headers=hm_h, json={"name": f"HMBlocked {uid}"})).status_code == 403

        # HR Manager and Hiring Manager can access pipeline analytics
        assert (await client.get("/api/v1/analytics/recruiter", headers=hr_h)).status_code == 200
        assert (await client.get("/api/v1/analytics/recruiter", headers=hm_h)).status_code == 200

        # Recruiter creates company and two jobs
        comp_id = (await client.post("/api/v1/companies", headers=rec_h, json={"name": f"Stage2Co {uid}"})).json()["id"]
        job1_id = (await client.post("/api/v1/jobs", headers=rec_h, json={
            "company_id": comp_id, "title": "Role One", "description": "Python FastAPI engineer", "location": "Remote"
        })).json()["id"]
        job2_id = (await client.post("/api/v1/jobs", headers=rec_h, json={
            "company_id": comp_id, "title": "Role Two", "description": "React Next.js engineer", "location": "Remote"
        })).json()["id"]

        # Candidate applies to Role One
        app_id = (await client.post("/api/v1/job-applications", headers=cand_h, json={"job_id": job1_id})).json()["id"]

        # Test invalid state machine transition: APPLIED -> HIRED directly (must reject with 400)
        bad_trans = await client.patch(f"/api/v1/job-applications/{app_id}/status", headers=rec_h, json={"status": "HIRED"})
        assert bad_trans.status_code == 400

        # Reject then verify REJECTED -> HIRED is blocked, while REJECTED -> REVIEWING works
        assert (await client.patch(f"/api/v1/job-applications/{app_id}/status", headers=rec_h, json={"status": "REJECTED"})).status_code == 200
        assert (await client.patch(f"/api/v1/job-applications/{app_id}/status", headers=rec_h, json={"status": "HIRED"})).status_code == 400
        assert (await client.patch(f"/api/v1/job-applications/{app_id}/status", headers=hr_h, json={"status": "REVIEWING"})).status_code == 200
        assert (await client.patch(f"/api/v1/job-applications/{app_id}/status", headers=hr_h, json={"status": "SHORTLISTED"})).status_code == 200

        # Schedule interview for Role One at 2027-01-15T10:00:00Z
        inv1 = await client.post("/api/v1/interview/invite", headers=rec_h, json={
            "candidate_id": cand_id,
            "job_id": job1_id,
            "scheduled_date": "2027-01-15T10:00:00Z",
        })
        assert inv1.status_code in [200, 201]
        inv1_id = inv1.json()["id"]
        assert (await client.post(f"/api/v1/interview/{inv1_id}/respond-invitation", headers=cand_h, json={"action": "ACCEPT"})).status_code == 200

        # Conflict prevention: scheduling same candidate for Role Two 10 mins later must return 409
        inv2 = await client.post("/api/v1/interview/invite", headers=rec_h, json={
            "candidate_id": cand_id,
            "job_id": job2_id,
            "scheduled_date": "2027-01-15T10:10:00Z",
        })
        assert inv2.status_code == 409

        # Hiring Manager records human decision & Recruiter/Candidate can cancel
        dec_resp = await client.post(f"/api/v1/interview/{inv1_id}/decision", headers=hm_h, json={
            "decision": "RECOMMEND_NEXT_ROUND",
            "notes": "Strong technical profile reviewed by hiring manager"
        })
        assert dec_resp.status_code == 200
        assert dec_resp.json()["recommendation"] == "RECOMMEND_NEXT_ROUND"

        cancel_resp = await client.post(f"/api/v1/interview/{inv1_id}/cancel", headers=cand_h, json={"reason": "Rescheduling needed"})
        assert cancel_resp.status_code == 200
        assert cancel_resp.json()["interview_status"] == "CANCELLED"
