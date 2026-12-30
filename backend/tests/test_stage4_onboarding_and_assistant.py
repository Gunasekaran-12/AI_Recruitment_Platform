import uuid
import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.mark.asyncio
async def test_stage4_onboarding_and_role_scoped_assistant():
    transport = ASGITransport(app=app)
    uid = uuid.uuid4().hex[:8]
    pwd = "Password123!"

    cand_email = f"s4_cand_{uid}@example.com"
    rec_email = f"s4_rec_{uid}@example.com"

    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        # 1. Unauthenticated requests blocked
        assert (await client.get("/api/v1/onboarding/status")).status_code == 401
        assert (await client.post("/api/v1/ai/assistant", json={"question": "How do I apply?"})).status_code == 401

        # Register Candidate & Recruiter
        assert (await client.post("/api/v1/users", json={
            "email": cand_email, "password": pwd, "first_name": "Onboard", "last_name": "Cand", "role": "candidate"
        })).status_code == 201
        assert (await client.post("/api/v1/users", json={
            "email": rec_email, "password": pwd, "first_name": "Onboard", "last_name": "Rec", "role": "recruiter"
        })).status_code == 201

        cand_tok = (await client.post("/api/v1/auth/login", json={"email": cand_email, "password": pwd})).json()["access_token"]
        rec_tok = (await client.post("/api/v1/auth/login", json={"email": rec_email, "password": pwd})).json()["access_token"]
        cand_h = {"Authorization": f"Bearer {cand_tok}"}
        rec_h = {"Authorization": f"Bearer {rec_tok}"}

        # 2. Candidate initial onboarding status -> not prompted, 8 steps, 0%
        s0 = await client.get("/api/v1/onboarding/status", headers=cand_h)
        assert s0.status_code == 200
        d0 = s0.json()
        assert d0["role"] == "candidate"
        assert d0["prompted"] is False
        assert len(d0["steps"]) == 8
        assert d0["progress_pct"] == 0
        assert d0["steps"][0]["key"] == "complete_profile"
        assert d0["steps"][0]["is_completed"] is False

        # 3. Choose guided walkthrough & advance step
        s1 = await client.put(
            "/api/v1/onboarding/status",
            json={"prompted": True, "choice": "guided", "current_step": 1},
            headers=cand_h,
        )
        assert s1.status_code == 200
        assert s1.json()["prompted"] is True
        assert s1.json()["choice"] == "guided"
        assert s1.json()["current_step"] == 1

        # 4. Complete real candidate profile -> milestone flips in DB
        prof_res = await client.post(
            "/api/v1/candidate-profiles",
            json={
                "headline": "Full Stack Engineer",
                "bio": "Experienced engineer building scalable web platforms with React and Python.",
                "location": "Remote",
                "total_experience_years": 4,
            },
            headers=cand_h,
        )
        assert prof_res.status_code == 201

        s2 = await client.get("/api/v1/onboarding/status", headers=cand_h)
        assert s2.status_code == 200
        d2 = s2.json()
        assert d2["steps"][0]["is_completed"] is True
        assert d2["completed_count"] >= 1
        assert d2["progress_pct"] > 0

        # 5. Restart onboarding tour resets cursor without losing real DB progress
        r_res = await client.post("/api/v1/onboarding/restart", headers=cand_h)
        assert r_res.status_code == 200
        assert r_res.json()["current_step"] == 0
        assert r_res.json()["skipped"] is False
        assert r_res.json()["steps"][0]["is_completed"] is True

        # 6. Recruiter onboarding status reflects recruiter steps
        rec_s = await client.get("/api/v1/onboarding/status", headers=rec_h)
        assert rec_s.status_code == 200
        assert rec_s.json()["role"] == "recruiter"
        assert any(st["key"] == "create_job" for st in rec_s.json()["steps"])

        # 7. Contextual AI assistant enforces role scoping
        c_help = await client.post(
            "/api/v1/ai/assistant",
            json={"question": "How do I upload my resume?", "current_path": "/upload"},
            headers=cand_h,
        )
        assert c_help.status_code == 200
        ch = c_help.json()
        assert ch["role"] == "candidate"
        assert ch["answer"]
        assert all("/recruiter" not in lk["href"] and "/admin" not in lk["href"] for lk in ch["links"])

        r_help = await client.post(
            "/api/v1/ai/assistant",
            json={"question": "How do I review interview results?", "current_path": "/recruiter/interviews"},
            headers=rec_h,
        )
        assert r_help.status_code == 200
        rh = r_help.json()
        assert rh["role"] == "recruiter"
        assert any(lk["href"] == "/recruiter/interviews" for lk in rh["links"])
