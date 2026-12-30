"""
Resume Service

Handles business logic for resume management including file storage operations on disk,
mime validations, file size checks, default flag unsetting, download pathways, and RBAC safety.
"""

from datetime import datetime, timezone
import math
import os
import uuid

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models.user import User, UserRole
from app.models.resume import Resume
from app.repositories.resume_repository import ResumeRepository
from app.repositories.job_application_repository import JobApplicationRepository
from app.schemas.resume import (
    PaginatedResumeResponse,
    ResumeResponse,
    ResumeUpdate,
)
from app.services.resume_parser_service import ResumeParserService

settings = get_settings()

ALLOWED_EXTENSIONS = {".pdf", ".docx"}
ALLOWED_MIME_TYPES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword"
}


class ResumeService:
    """
    Service layer orchestrating file uploading, storage on disk, and DB references.
    """

    def __init__(
        self,
        resume_repo: ResumeRepository | None = None,
        application_repo: JobApplicationRepository | None = None,
        parser_service: ResumeParserService | None = None
    ):
        self.resume_repo = resume_repo or ResumeRepository()
        self.application_repo = application_repo or JobApplicationRepository()
        self.parser_service = parser_service or ResumeParserService()

    async def upload_resume(
        self,
        db: AsyncSession,
        file: UploadFile,
        current_user: User
    ) -> ResumeResponse:
        """
        Validates, saves the uploaded resume on disk, extracts text, and creates database record.
        """
        # Validate User Role
        user_role_str = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
        if user_role_str not in [UserRole.ADMIN.value, UserRole.CANDIDATE.value]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only candidates or administrators can upload resumes."
            )

        # 1. Validate File Extension & Sanitize Filename
        raw_name = os.path.basename(file.filename or "resume.pdf")
        original_name = "".join(c for c in raw_name if c.isalnum() or c in "._- ").strip() or "resume.pdf"
        _, ext = os.path.splitext(original_name.lower())
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unsupported file extension. Only PDF and DOCX files are allowed."
            )

        # 2. Validate MIME Type
        mime_type = file.content_type
        if mime_type not in ALLOWED_MIME_TYPES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid file format/MIME type."
            )

        # 3. Validate File Size & Magic Signature (blocks executable/script spoofing)
        contents = await file.read()
        file_size = len(contents)
        if file_size == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty."
            )
        if file_size > settings.MAX_UPLOAD_SIZE:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File too large. Maximum allowed size is {settings.MAX_UPLOAD_SIZE / (1024 * 1024):.1f}MB."
            )
        if ext == ".pdf":
            if not contents.lstrip()[:16].startswith(b"%PDF-"):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid PDF file signature."
                )
        elif ext == ".docx":
            import io
            import zipfile
            if not contents.startswith(b"PK\x03\x04"):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid DOCX archive signature."
                )
            try:
                with zipfile.ZipFile(io.BytesIO(contents), "r") as zf:
                    if "word/document.xml" not in zf.namelist():
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail="Uploaded archive is not a valid DOCX document."
                        )
            except zipfile.BadZipFile:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Corrupt DOCX archive."
                )
        await file.seek(0)

        # Ensure upload directory exists
        os.makedirs(settings.UPLOAD_DIRECTORY, exist_ok=True)

        # 4. Generate Secure Unique Local Filename
        secure_filename = f"{current_user.id}_{uuid.uuid4().hex}{ext}"
        local_file_path = os.path.join(settings.UPLOAD_DIRECTORY, secure_filename)

        # Save to disk
        try:
            with open(local_file_path, "wb") as f:
                f.write(contents)
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to write file to storage: {str(e)}"
            )

        # 5. Extract Text from Resume File
        extracted_text = self.parser_service.extract_resume_text(local_file_path, mime_type)
        parsing_status = "parsed" if extracted_text else "uploaded"

        # 6. Handle Versioning
        version = await self.resume_repo.get_next_version(db, current_user.id, original_name)

        # Check if this is candidate's first resume -> make default
        resumes, total = await self.resume_repo.list_by_candidate(db, current_user.id, page=1, size=1)
        is_default = (total == 0)

        # If it is default, unset any prior default resumes just in case
        if is_default:
            await self.resume_repo.unset_default_resumes(db, current_user.id)

        # Create record
        resume_data = {
            "candidate_id": current_user.id,
            "file_name": secure_filename,
            "original_file_name": original_name,
            "file_path": local_file_path,
            "file_url": f"/api/v1/resumes/{secure_filename}", # logical path
            "file_size": file_size,
            "file_type": mime_type,
            "extracted_text": extracted_text,
            "status": parsing_status,
            "resume_version": version,
            "is_default": is_default,
            "upload_source": "web"
        }

        resume = await self.resume_repo.create(db, resume_data)

        # Auto-trigger AI resume analysis after upload
        if extracted_text:
            try:
                from app.services.resume_analysis_service import ResumeAnalysisService
                analysis_svc = ResumeAnalysisService()
                await analysis_svc.parse_and_analyze_resume(
                    db=db,
                    resume_id=resume.id,
                    force_reparse=False,
                    current_user=current_user
                )
            except Exception as analysis_err:
                import logging
                logging.getLogger(__name__).warning(
                    f"Auto-analysis after upload failed for resume {resume.id}: {analysis_err}"
                )

        return ResumeResponse.model_validate(resume)

    async def set_default_resume(
        self,
        db: AsyncSession,
        resume_id: str,
        current_user: User
    ) -> ResumeResponse:
        """
        Marks a specific resume as candidate's default primary resume.
        """
        resume = await self.resume_repo.get_by_id(db, resume_id=resume_id)
        if not resume:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Resume not found."
            )

        if resume.candidate_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not own this resume."
            )

        # Unset all default resumes for this candidate
        await self.resume_repo.unset_default_resumes(db, current_user.id)

        # Mark current one as default
        updated = await self.resume_repo.update(db, resume, {"is_default": True})
        return ResumeResponse.model_validate(updated)

    async def get_resume_by_id(
        self,
        db: AsyncSession,
        resume_id: str,
        current_user: User
    ) -> ResumeResponse:
        """
        Retrieves resume metadata. Enforces RBAC permissions.
        Candidates see own. Recruiters see if candidate has applied to their job with this resume.
        """
        resume = await self.resume_repo.get_by_id(db, resume_id=resume_id)
        if not resume:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Resume not found."
            )

        # Authorize access
        await self._verify_resume_access(db, resume, current_user)

        return ResumeResponse.model_validate(resume)

    async def download_resume_file(
        self,
        db: AsyncSession,
        resume_id: str,
        current_user: User
    ) -> tuple[str, str]:
        """
        Verifies download permissions and returns file path and original name.
        """
        resume = await self.resume_repo.get_by_id(db, resume_id=resume_id)
        if not resume:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Resume not found."
            )

        # Authorize access
        await self._verify_resume_access(db, resume, current_user)

        upload_root = os.path.realpath(settings.UPLOAD_DIRECTORY)
        resolved_path = os.path.realpath(resume.file_path)
        if not resolved_path.startswith(upload_root + os.sep) and resolved_path != upload_root:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Invalid storage path for resume file."
            )

        if not os.path.exists(resolved_path):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Physical resume file missing on server."
            )

        return resolved_path, resume.original_file_name

    async def update_resume(
        self,
        db: AsyncSession,
        resume_id: str,
        update_data: ResumeUpdate,
        current_user: User
    ) -> ResumeResponse:
        """
        Updates resume details (original_file_name, default status).
        """
        resume = await self.resume_repo.get_by_id(db, resume_id=resume_id)
        if not resume:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Resume not found."
            )

        if resume.candidate_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to update this resume."
            )

        payload = update_data.model_dump(exclude_unset=True)

        if "is_default" in payload and payload["is_default"] is True:
            await self.resume_repo.unset_default_resumes(db, current_user.id)

        updated = await self.resume_repo.update(db, resume, payload)
        return ResumeResponse.model_validate(updated)

    async def delete_resume(
        self,
        db: AsyncSession,
        resume_id: str,
        current_user: User
    ) -> dict[str, str]:
        """
        Soft deletes resume metadata and unsets default status.
        """
        resume = await self.resume_repo.get_by_id(db, resume_id=resume_id)
        if not resume:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Resume not found."
            )

        user_role_str = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
        if user_role_str != UserRole.ADMIN.value and resume.candidate_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to delete this resume."
            )

        await self.resume_repo.soft_delete(db, resume)
        return {
            "status": "success",
            "message": "Resume successfully archived."
        }

    async def list_my_resumes(
        self,
        db: AsyncSession,
        page: int = 1,
        size: int = 10,
        current_user: User | None = None
    ) -> PaginatedResumeResponse:
        """
        Lists candidate's uploaded resumes.
        """
        if not current_user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required."
            )

        size = min(max(1, size), 100)
        page = max(1, page)

        resumes, total = await self.resume_repo.list_by_candidate(
            db=db,
            candidate_id=current_user.id,
            page=page,
            size=size
        )

        pages = math.ceil(total / size) if total > 0 else 0
        items = [ResumeResponse.model_validate(r) for r in resumes]

        return PaginatedResumeResponse(
            items=items,
            total=total,
            page=page,
            size=size,
            pages=pages
        )

    async def _verify_resume_access(self, db: AsyncSession, resume: Resume, user: User) -> None:
        """
        Internal checker helper for security:
        - Candidate owner has access.
        - Admin, HR Manager, and Hiring Manager have authorized access.
        - Recruiter who owns a job application matching this resume_id has access.
        """
        from sqlalchemy import select
        from app.models.job_application import JobApplication

        user_role_str = (user.role.value if hasattr(user.role, "value") else str(user.role)).lower()
        if user_role_str in {UserRole.ADMIN.value, UserRole.HR_MANAGER.value, UserRole.HIRING_MANAGER.value}:
            return

        if str(resume.candidate_id) == str(user.id):
            return

        if user_role_str == UserRole.RECRUITER.value:
            stmt = select(JobApplication.id).where(
                JobApplication.resume_id == resume.id,
                JobApplication.recruiter_id == str(user.id),
                JobApplication.deleted_at.is_(None),
            ).limit(1)
            res = await db.execute(stmt)
            if res.scalar_one_or_none() is not None:
                return

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have authorization to access this resume."
        )
