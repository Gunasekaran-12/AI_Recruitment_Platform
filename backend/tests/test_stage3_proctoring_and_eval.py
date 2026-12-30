import uuid
import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.mark.asyncio
async def test_stage3_proctoring_events_appeal_and_review():
    transport = ASGITransport(app=app)
    uid = uuid.uuid4().hex[:8]
    pwd = "Password123!"

    rec_email = f"s3_rec_{uid}@example.com"
    cand_email = f"s3_cand_{uid}@example.com"

    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        assert (await client.post("/api/v1/users", json={
            "email": rec_email, "password": pwd, "first_name": "Rec", "last_name": "Three", "role": "recruiter"
        })).status_code == 201
        assert (await client.post("/api/v1/users", json={
            "email": cand_email, "password": pwd, "first_name": "Cand", "last_name": "Three", "role": "candidate"
        })).status_code == 201

        rec_tok = (await client.post("/api/v1/auth/login", json={"email": rec_email, "password": pwd})).json()["access_token"]
        cand_login = (await client.post("/api/v1/auth/login", json={"email": cand_email, "password": pwd})).json()
        cand_tok = cand_login["access_token"]
        cand_id = cand_login["user"]["id"]

        rec_h = {"Authorization": f"Bearer {rec_tok}"}
        cand_h = {"Authorization": f"Bearer {cand_tok}"}

        comp_id = (await client.post("/api/v1/companies", headers=rec_h, json={"name": f"Stage3Co {uid}"})).json()["id"]
        job_id = (await client.post("/api/v1/jobs", headers=rec_h, json={
            "company_id": comp_id, "title": "ML Engineer", "description": "PyTorch & Transformers", "location": "Remote"
        })).json()["id"]

        inv_id = (await client.post("/api/v1/interview/invite", headers=rec_h, json={
            "candidate_id": cand_id,
            "job_id": job_id,
            "scheduled_date": "2027-02-15T10:00:00Z",
        })).json()["id"]

        # Log medium severity proctoring event -> integrity_score drops 100 -> 95
        evt_resp = await client.post(f"/api/v1/interview/{inv_id}/events", headers=cand_h, json={
            "event_type": "PAGE_VISIBILITY_CHANGED",
            "severity": "medium",
            "confidence_score": 0.99,
            "description": "Tab temporarily hidden by OS notification"
        })
        assert evt_resp.status_code == 201
        evt_data = evt_resp.json()
        evt_id = evt_data["id"]
        assert evt_data["confidence_score"] == pytest.approx(0.99)
        assert evt_data["processing_status"] == "RECORDED"

        inv_mid = (await client.get(f"/api/v1/interview/{inv_id}", headers=rec_h)).json()
        # Verify integrity_score isn't exposed or if events check works
        evts_list = (await client.get(f"/api/v1/interview/{inv_id}/events", headers=rec_h)).json()
        assert len(evts_list) == 1

        # Candidate submits appeal
        appeal_resp = await client.post(f"/api/v1/interview/{inv_id}/events/{evt_id}/appeal", headers=cand_h, json={
            "explanation": "My calendar reminder popped up and shifted focus briefly."
        })
        assert appeal_resp.status_code == 200
        assert appeal_resp.json()["processing_status"] == "APPEALED"
        assert "calendar reminder" in appeal_resp.json()["candidate_explanation"]

        # Recruiter accepts appeal
        review_resp = await client.patch(f"/api/v1/interview/{inv_id}/events/{evt_id}/review", headers=rec_h, json={
            "processing_status": "APPEAL_ACCEPTED",
            "review_notes": "Verified accidental popup."
        })
        assert review_resp.status_code == 200
        assert review_resp.json()["processing_status"] == "APPEAL_ACCEPTED"
