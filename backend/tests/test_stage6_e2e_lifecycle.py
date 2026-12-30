from datetime import datetime, timedelta, timezone
import random
import uuid
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.main import app
from app.database.session import AsyncSessionLocal
from app.models.user import User, UserRole
from app.core.security import hash_password
from app.core.rate_limit import auth_rate_limiter


@pytest.mark.asyncio
async def test_stage6_full_e2e_recruitment_lifecycle_and_rate_limit():
    transport = ASGITransport(app=app)
    uid = uuid.uuid4().hex[:8]
    pwd = "Password123!"

    cand_email = f"s6_cand_{uid}@example.com"
    rec_email = f"s6_rec_{uid}@example.com"
    hm_email = f"s6_hm_{uid}@example.com"
    admin_email = f"s6_adm_{uid}@example.com"

    # Seed Hiring Manager & Admin directly (public endpoint forbids self-registering privileged roles)
    async with AsyncSessionLocal() as db:
        for em, fn, rl in [
            (hm_email, "Hiring", UserRole.HIRING_MANAGER.value),
            (admin_email, "Sys", UserRole.ADMIN.value),
        ]:
            db.add(User(
                email=em,
                hashed_password=hash_password(pwd),
                first_name=fn,
                last_name="E2E",
                role=rl,
                is_active=True,
                is_verified=True,
            ))
        await db.commit()

    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        # 1. Public Registration (Candidate & Recruiter)
        assert (await client.post("/api/v1/users", json={
            "email": cand_email, "password": pwd, "first_name": "E2E", "last_name": "Candidate", "role": "candidate"
        })).status_code == 201
        assert (await client.post("/api/v1/users", json={
            "email": rec_email, "password": pwd, "first_name": "E2E", "last_name": "Recruiter", "role": "recruiter"
        })).status_code == 201

        # 2. Log in all participants
        cand_tok = (await client.post("/api/v1/auth/login", json={"email": cand_email, "password": pwd})).json()["access_token"]
        rec_tok = (await client.post("/api/v1/auth/login", json={"email": rec_email, "password": pwd})).json()["access_token"]
        hm_tok = (await client.post("/api/v1/auth/login", json={"email": hm_email, "password": pwd})).json()["access_token"]
        admin_tok = (await client.post("/api/v1/auth/login", json={"email": admin_email, "password": pwd})).json()["access_token"]

        cand_h = {"Authorization": f"Bearer {cand_tok}"}
        rec_h = {"Authorization": f"Bearer {rec_tok}"}
        hm_h = {"Authorization": f"Bearer {hm_tok}"}
        admin_h = {"Authorization": f"Bearer {admin_tok}"}

        cand_id = (await client.get("/api/v1/auth/me", headers=cand_h)).json()["id"]

        # 3. Candidate Profile Creation & Resume Upload
        assert (await client.post("/api/v1/candidate-profiles", json={
            "headline": "Backend Systems Engineer",
            "bio": "Python, FastAPI, Async SQLAlchemy, MySQL, React.",
            "location": "Remote",
            "total_experience_years": 5,
        }, headers=cand_h)).status_code == 201

        resume_bytes = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
        up_res = await client.post(
            "/api/v1/resumes/upload",
            files={"file": ("e2e_resume.pdf", resume_bytes, "application/pdf")},
            headers=cand_h,
        )
        assert up_res.status_code == 201
        resume_id = up_res.json()["id"]

        # 4. Recruiter Company Setup & Job Posting + Publish
        comp_res = await client.post("/api/v1/companies", json={
            "name": f"E2E Enterprise Corp {uid}",
            "industry": "Software",
            "location": "Remote",
            "description": "Enterprise recruitment testing company",
        }, headers=rec_h)
        assert comp_res.status_code == 201
        comp_id = comp_res.json()["id"]

        job_res = await client.post("/api/v1/jobs", json={
            "company_id": comp_id,
            "title": f"Senior Backend Engineer {uid}",
            "description": "Build resilient distributed systems in Python and FastAPI.",
            "requirements": "5+ years Python, MySQL, Distributed Systems",
            "location": "Remote",
            "work_mode": "remote",
            "employment_type": "full_time",
            "experience_level": "senior",
        }, headers=rec_h)
        assert job_res.status_code == 201
        job_id = job_res.json()["id"]

        pub_res = await client.patch(f"/api/v1/jobs/{job_id}/publish", headers=rec_h)
        assert pub_res.status_code == 200
        assert pub_res.json()["status"] == "published"

        # 5. Candidate Discovers Job & Applies
        search_res = await client.get(f"/api/v1/jobs/search?keyword={uid}", headers=cand_h)
        assert search_res.status_code == 200
        assert any(j["id"] == job_id for j in search_res.json()["items"])

        app_res = await client.post("/api/v1/job-applications", json={
            "job_id": job_id,
            "resume_id": resume_id,
            "cover_letter": "Excited to contribute to your backend architecture.",
        }, headers=cand_h)
        assert app_res.status_code == 201
        app_id = app_res.json()["id"]
        assert app_res.json()["status"] == "APPLIED"

        # 6. Recruiter Shortlists via State Machine
        sl_res = await client.patch(
            f"/api/v1/job-applications/{app_id}/status",
            json={"status": "SHORTLISTED"},
            headers=rec_h,
        )
        assert sl_res.status_code == 200
        assert sl_res.json()["status"] == "SHORTLISTED"

        # 7. Recruiter Invites Candidate -> INVITED -> Candidate Accepts -> SCHEDULED
        slot = datetime(2028, 11, random.randint(1, 28), random.randint(0, 23), random.randint(0, 59), tzinfo=timezone.utc).isoformat()
        inv_res = await client.post("/api/v1/interview/invite", json={
            "candidate_id": cand_id,
            "job_id": job_id,
            "application_id": app_id,
            "scheduled_date": slot,
            "interview_round": "Technical Round",
            "interview_type": "VIDEO",
            "screen_share_required": True,
        }, headers=rec_h)
        assert inv_res.status_code == 201
        interview_id = inv_res.json()["id"]
        assert inv_res.json()["interview_status"] == "INVITED"

        acc_res = await client.post(
            f"/api/v1/interview/{interview_id}/respond-invitation",
            json={"action": "ACCEPT"},
            headers=cand_h,
        )
        assert acc_res.status_code == 200
        assert acc_res.json()["interview_status"] == "SCHEDULED"

        # 8. Transparent Proctoring Telemetry Event & Candidate Appeal
        ev_res = await client.post(
            f"/api/v1/interview/{interview_id}/events",
            json={
                "event_type": "FULLSCREEN_EXITED",
                "severity": "low",
                "description": "Candidate accidentally pressed Escape",
                "confidence_score": 0.99,
            },
            headers=cand_h,
        )
        assert ev_res.status_code in (200, 201)
        events_list = (await client.get(f"/api/v1/interview/{interview_id}/events", headers=cand_h)).json()
        assert len(events_list) >= 1
        event_id = events_list[0]["id"]

        appeal_res = await client.post(
            f"/api/v1/interview/{interview_id}/events/{event_id}/appeal",
            json={"explanation": "I exited fullscreen briefly to adjust OS audio output."},
            headers=cand_h,
        )
        assert appeal_res.status_code == 200

        # 9. Hiring Manager & Recruiter Human Review & Final Decision
        hm_detail = await client.get(f"/api/v1/interview/{interview_id}", headers=hm_h)
        assert hm_detail.status_code == 200

        dec_res = await client.post(
            f"/api/v1/interview/{interview_id}/decision",
            json={"decision": "RECOMMEND_NEXT_ROUND", "notes": "Strong architecture fundamentals; cleared by hiring team."},
            headers=hm_h,
        )
        assert dec_res.status_code == 200

        # 10. Candidate Received Notifications & Admin Audit Logs Show Trail
        notifs = await client.get("/api/v1/notifications/me", headers=cand_h)
        assert notifs.status_code == 200
        assert notifs.json()["total"] >= 1

        audit_res = await client.get("/api/v1/audit-logs?page=1&size=20", headers=admin_h)
        assert audit_res.status_code == 200

        # 11. Auth Rate Limiter Verification (isolated & cleanly restored)
        try:
            await auth_rate_limiter.reset()
            auth_rate_limiter._override_limit = 3
            statuses = []
            for _ in range(4):
                r = await client.post("/api/v1/auth/login", json={"email": cand_email, "password": "WrongPassword!"})
                statuses.append(r.status_code)
                if r.status_code == 429:
                    assert "retry-after" in {k.lower(): v for k, v in r.headers.items()}
            assert statuses == [401, 401, 401, 429]
        finally:
            auth_rate_limiter._override_limit = None
            await auth_rate_limiter.reset()
