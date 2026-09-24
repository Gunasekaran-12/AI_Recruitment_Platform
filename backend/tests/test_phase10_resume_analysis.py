"""
Phase 10 Integration Tests: AI Resume Analysis System

Tests complete end-to-end workflow:
1. Candidate Authentication & Token retrieval
2. PDF Resume Upload & File validation
3. Text extraction & Database verification (extracted_text & status)
4. AI Resume Analysis (skills, education, experience, ATS score)
5. AI Job Matching (Sentence Transformers / Cosine Similarity match percentage)
"""

import io
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.database.session import get_db


async def test_complete_phase10_ai_resume_analysis_flow():
    import uuid
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        # 1. Register candidate user
        uid = uuid.uuid4().hex[:8]
        candidate_email = f"phase10_cand_{uid}@example.com"
        password = "Password123!"

        reg_resp = await client.post(
            "/api/v1/users",
            json={
                "email": candidate_email,
                "password": password,
                "first_name": "AI",
                "last_name": "Candidate",
                "role": "candidate"
            }
        )
        login_resp = await client.post(
            "/api/v1/auth/login",
            json={"email": candidate_email, "password": password}
        )


        assert login_resp.status_code == 200
        token = login_resp.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # 2. Upload Dummy PDF Resume
        pdf_content = (
            b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"
            b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"
            b"3 0 obj\n<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>\nendobj\n"
            b"4 0 obj\n<< /Length 250 >>\nstream\n"
            b"BT /F1 12 Tf 72 712 Td (John Doe - Senior Software Engineer with Python FastAPI React Docker PostgreSQL AWS 5 years experience) Tj ET\n"
            b"endstream\nendobj\nxref\n0 5\n0000000000 65535 f \n"
            b"trailer\n<< /Root 1 0 R /Size 5 >>\nstartxref\n300\n%%EOF"
        )

        files = {
            "file": ("test_resume.pdf", io.BytesIO(pdf_content), "application/pdf")
        }

        upload_resp = await client.post("/api/v1/resumes/upload", headers=headers, files=files)
        assert upload_resp.status_code == 201
        resume_data = upload_resp.json()

        resume_id = resume_data["id"]
        assert resume_id is not None
        assert "status" in resume_data

        # 3. Analyze Resume
        analyze_resp = await client.post(f"/api/v1/resumes/{resume_id}/analyze", headers=headers)
        assert analyze_resp.status_code == 200
        analysis_data = analyze_resp.json()

        assert "extracted_skills" in analysis_data
        assert "ats_score" in analysis_data
        assert analysis_data["ats_score"] > 0

        # 4. Also test /api/v1/ai/parse-resume
        parse_resp = await client.post(
            "/api/v1/ai/parse-resume",
            headers=headers,
            json={"resume_id": resume_id}
        )
        assert parse_resp.status_code == 200

        # 5. Create a sample recruiter & job for matching test
        recruiter_email = f"phase10_rec_{uid}@example.com"
        rec_reg = await client.post(
            "/api/v1/users",
            json={
                "email": recruiter_email,
                "password": password,
                "first_name": "AI",
                "last_name": "Recruiter",
                "role": "recruiter"
            }
        )
        rec_login = await client.post(
            "/api/v1/auth/login",
            json={"email": recruiter_email, "password": password}
        )
        rec_token = rec_login.json()["access_token"]
        rec_headers = {"Authorization": f"Bearer {rec_token}"}

        # Create company for recruiter
        comp_resp = await client.post(
            "/api/v1/companies",
            headers=rec_headers,
            json={
                "name": f"AI Tech Solutions Inc {uid}",
                "description": "Leading AI recruitment technology firm.",
                "industry": "Information Technology",
                "location": "San Francisco, CA"
            }
        )
        assert comp_resp.status_code == 201
        company_id = comp_resp.json()["id"]

        # Post a published job position
        job_resp = await client.post(
            "/api/v1/jobs",
            headers=rec_headers,
            json={
                "company_id": company_id,
                "title": "Senior Python Developer",
                "description": "Seeking Python engineer with FastAPI, PostgreSQL, Docker experience.",
                "skills": ["Python", "FastAPI", "Docker", "PostgreSQL"],
                "experience_level": "senior",
                "location": "Remote"
            }
        )
        assert job_resp.status_code in [200, 201]
        job_id = job_resp.json()["id"]

        # 6. Test Job Matching
        match_resp = await client.post(
            "/api/v1/ai/match-job",
            headers=headers,
            json={
                "job_id": job_id,
                "resume_id": resume_id
            }
        )
        assert match_resp.status_code == 200
        match_data = match_resp.json()

        assert "match_percentage" in match_data
        assert "matching_skills" in match_data
        assert "candidate_ranking_score" in match_data
        assert match_data["match_percentage"] > 0
