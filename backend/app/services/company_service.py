"""
Company Service

Business logic layer for Company operations, including authorization enforcement,
uniqueness validation, soft deletes, and pagination response calculation.
"""

import math

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User, UserRole
from app.repositories.company_repository import CompanyRepository
from app.schemas.company import (
    CompanyCreate,
    CompanyResponse,
    CompanyUpdate,
    PaginatedCompanyResponse,
)


class CompanyService:
    """
    Service layer for managing Company business logic.
    """

    def __init__(self, company_repo: CompanyRepository | None = None):
        self.company_repo = company_repo or CompanyRepository()

    async def create_company(
        self,
        db: AsyncSession,
        company_data: CompanyCreate,
        current_user: User
    ) -> CompanyResponse:
        """
        Creates a new company record.
        Only Admins and Recruiters can create companies.
        """
        # RBAC Check: Candidate role cannot create companies
        user_role_str = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
        if user_role_str not in [UserRole.ADMIN.value, UserRole.RECRUITER.value]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only Recruiters and Admins are authorized to create companies."
            )

        # Uniqueness check on Company Name
        existing = await self.company_repo.get_by_name(db, name=company_data.name)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Company with name '{company_data.name}' already exists."
            )

        payload = company_data.model_dump()
        payload["created_by"] = current_user.id
        payload["status"] = "active"

        company = await self.company_repo.create(db, payload)
        return CompanyResponse.model_validate(company)

    async def get_my_company(
        self,
        db: AsyncSession,
        current_user: User
    ) -> CompanyResponse | None:
        """
        Retrieves company created by or associated with the current recruiter.
        """
        from sqlalchemy import select
        from app.models.company import Company
        stmt = (
            select(Company)
            .where(Company.created_by == current_user.id, Company.deleted_at.is_(None))
            .order_by(Company.created_at.desc())
            .limit(1)
        )
        res = await db.execute(stmt)
        company = res.scalars().first()
        if not company:
            return None
        return CompanyResponse.model_validate(company)

    async def get_company_by_id(
        self,
        db: AsyncSession,
        company_id: str
    ) -> CompanyResponse:
        """
        Retrieves a company by ID.
        """
        company = await self.company_repo.get_by_id(db, company_id=company_id)
        if not company:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Company not found."
            )
        return CompanyResponse.model_validate(company)

    async def update_company(
        self,
        db: AsyncSession,
        company_id: str,
        update_data: CompanyUpdate,
        current_user: User
    ) -> CompanyResponse:
        """
        Updates company details.
        Admin can update any company; Recruiter can only update companies they created.
        """
        company = await self.company_repo.get_by_id(db, company_id=company_id)
        if not company:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Company not found."
            )

        # Ownership / Role-based permission check
        user_role_str = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
        if user_role_str != UserRole.ADMIN.value and company.created_by != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to edit this company because you are not the creator."
            )

        payload = update_data.model_dump(exclude_unset=True)

        # If updating company name, check for duplicate conflicts
        if "name" in payload and payload["name"]:
            name_check = await self.company_repo.get_by_name(db, name=payload["name"])
            if name_check and name_check.id != company.id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Company with name '{payload['name']}' already exists."
                )

        updated_company = await self.company_repo.update(db, company, payload)
        return CompanyResponse.model_validate(updated_company)

    async def soft_delete_company(
        self,
        db: AsyncSession,
        company_id: str,
        current_user: User
    ) -> dict[str, str]:
        """
        Soft deletes a company record.
        Admin can delete any company; Recruiter can only delete companies they created.
        """
        company = await self.company_repo.get_by_id(db, company_id=company_id)
        if not company:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Company not found."
            )

        user_role_str = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
        if user_role_str != UserRole.ADMIN.value and company.created_by != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to delete this company."
            )

        await self.company_repo.soft_delete(db, company, deleted_by_id=current_user.id)
        return {
            "status": "success",
            "message": f"Company '{company.name}' successfully deleted."
        }

    async def search_and_list_companies(
        self,
        db: AsyncSession,
        page: int = 1,
        size: int = 10,
        search: str | None = None,
        sort: str = "created_at",
        order: str = "desc",
        industry: str | None = None,
        location: str | None = None,
        company_size: str | None = None
    ) -> PaginatedCompanyResponse:
        """
        Lists companies with search, filter, and pagination support.
        """
        # Limit page size bounds
        size = min(max(1, size), 100)
        page = max(1, page)

        companies, total = await self.company_repo.list_and_search(
            db=db,
            page=page,
            size=size,
            search=search,
            sort=sort,
            order=order,
            industry=industry,
            location=location,
            company_size=company_size
        )

        pages = math.ceil(total / size) if total > 0 else 0
        items = [CompanyResponse.model_validate(c) for c in companies]

        return PaginatedCompanyResponse(
            items=items,
            total=total,
            page=page,
            size=size,
            pages=pages
        )
