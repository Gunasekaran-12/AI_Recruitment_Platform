import uuid
import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.services.ai_interview_service import AIInterviewService
from app.services.code_sandbox_service import code_sandbox


@pytest.mark.asyncio
async def test_stage1_security_and_core_bug_fixes():
    transport = ASGITransport(app=app)
    uid = uuid.uuid4().hex[:8]
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        # 1. Public registration must block admin role escalation
        admin_reg = await client.post("/api/v1/users", json={
            "email": f"evil_admin_{uid}@example.com",
            "password": "Password123!",
            "first_name": "Evil",
            "last_name": "Admin",
            "role": "admin",
        })
        assert admin_reg.status_code == 403

        # 2. Register two candidates & two recruiters
        c1_email = f"s1_c1_{uid}@example.com"
        c2_email = f"s1_c2_{uid}@example.com"
        r1_email = f"s1_r1_{uid}@example.com"
        r2_email = f"s1_r2_{uid}@example.com"
        pwd = "Password123!"

        for email, role in [
            (c1_email, "candidate"),
            (c2_email, "candidate"),
            (r1_email, "recruiter"),
            (r2_email, "recruiter"),
        ]:
            resp = await client.post("/api/v1/users", json={
                "email": email,
                "password": pwd,
                "first_name": "Test",
                "last_name": role,
                "role": role,
            })
            assert resp.status_code == 201

        c1_login = await client.post("/api/v1/auth/login", json={"email": c1_email, "password": pwd})
        c2_login = await client.post("/api/v1/auth/login", json={"email": c2_email, "password": pwd})
        r1_login = await client.post("/api/v1/auth/login", json={"email": r1_email, "password": pwd})
        r2_login = await client.post("/api/v1/auth/login", json={"email": r2_email, "password": pwd})

        c1_id = c1_login.json()["user"]["id"]
        c2_id = c2_login.json()["user"]["id"]
        c1_h = {"Authorization": f"Bearer {c1_login.json()['access_token']}"}
        c2_h = {"Authorization": f"Bearer {c2_login.json()['access_token']}"}
        r1_h = {"Authorization": f"Bearer {r1_login.json()['access_token']}"}
        r2_h = {"Authorization": f"Bearer {r2_login.json()['access_token']}"}

        # 3. Candidate 2 cannot enumerate Candidate 1's user record
        enum_resp = await client.get(f"/api/v1/users/{c1_id}", headers=c2_h)
        assert enum_resp.status_code == 403

        # 4. Recruiter 1 creates a company; Recruiter 2 cannot post a job under Recruiter 1's company
        comp_resp = await client.post("/api/v1/companies", headers=r1_h, json={
            "name": f"Isolated Corp {uid}",
            "location": "Remote"
        })
        assert comp_resp.status_code == 201
        comp_id = comp_resp.json()["id"]

        cross_job = await client.post("/api/v1/jobs", headers=r2_h, json={
            "company_id": comp_id,
            "title": "Hijacked Posting",
            "description": "Should fail due to tenant check",
            "location": "Remote"
        })
        assert cross_job.status_code == 403

        # 5. Recruiter 1 creates job and invites Candidate 1; Candidate 2 & Recruiter 2 cannot view interview
        job_resp = await client.post("/api/v1/jobs", headers=r1_h, json={
            "company_id": comp_id,
            "title": "Backend Engineer",
            "description": "FastAPI and MySQL systems",
            "location": "Remote"
        })
        assert job_resp.status_code == 201
        job_id = job_resp.json()["id"]

        inv_resp = await client.post("/api/v1/interview/invite", headers=r1_h, json={
            "candidate_id": c1_id,
            "job_id": job_id,
            "scheduled_date": "2026-12-25T10:00:00Z",
            "interview_round": "TECHNICAL",
        })
        assert inv_resp.status_code in [200, 201]
        inv_id = inv_resp.json()["id"]

        # IDOR checks
        assert (await client.get(f"/api/v1/interview/{inv_id}", headers=c2_h)).status_code == 403
        assert (await client.get(f"/api/v1/interview/{inv_id}", headers=r2_h)).status_code == 403
        assert (await client.get(f"/api/v1/interview/candidate/{c1_id}", headers=c2_h)).status_code == 403
        assert (await client.get(f"/api/v1/interview/{inv_id}", headers=c1_h)).status_code == 200


@pytest.mark.asyncio
async def test_stage1_normalize_eval_and_sandbox():
    svc = AIInterviewService()
    normalized = svc._normalize_evaluation({
        "technical_score": 88,
        "communication_score": 84,
        "problem_solving_score": 90,
        "relevance_score": 86,
        "overall_score": 87,
        "strengths": ["Clear architecture explanation"],
        "weaknesses": ["Add complexity metrics"],
        "recommendation": "RECOMMEND",
        "summary": "Strong backend engineer."
    })
    assert normalized["overall_score"] == 87
    assert normalized["technical_score"] == 88

    res = await code_sandbox.execute_code("def solution(x):\n    return x * 2\nprint(solution(21))", language="python")
    assert res["status"] == "success"
    assert "42" in res["output"]

    blocked = await code_sandbox.execute_code("import os\nprint(os.listdir('.'))", language="python")
    assert blocked["status"] == "error"
