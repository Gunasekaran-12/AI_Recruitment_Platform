"""
Company API Endpoints

REST API endpoints for creating, listing, searching, updating, and soft deleting companies.
Protected by JWT authentication and Role-Based Access Control (RBAC).
"""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies.auth import get_current_active_user, require_recruiter
from app.database.session import get_db
from app.models.user import User
from app.schemas.company import (
    CompanyCreate,
    CompanyResponse,
    CompanyUpdate,
    PaginatedCompanyResponse,
)
from app.services.company_service import CompanyService

router = APIRouter(prefix="/companies", tags=["Companies"])

company_service = CompanyService()


@router.post(
    "",
    response_model=CompanyResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create New Company",
    description="Registers a new company record. Requires Recruiter or Admin role."
)
async def create_company(
    company_data: CompanyCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter)
) -> CompanyResponse:
    """
    Create company endpoint.
    """
    return await company_service.create_company(
        db=db,
        company_data=company_data,
        current_user=current_user
    )


@router.get(
    "/search",
    response_model=PaginatedCompanyResponse,
    status_code=status.HTTP_200_OK,
    summary="Search Companies",
    description="Search companies by query keyword across name, description, industry, and location."
)
async def search_companies(
    q: str | None = Query(default=None, alias="search", description="Search keyword query"),
    page: int = Query(default=1, ge=1, description="Page number"),
    size: int = Query(default=10, ge=1, le=100, description="Items per page"),
    sort: str = Query(default="created_at", description="Field to sort by"),
    order: str = Query(default="desc", pattern="^(asc|desc)$", description="Sort order (asc/desc)"),
    industry: str | None = Query(default=None, description="Filter by industry"),
    location: str | None = Query(default=None, description="Filter by location"),
    company_size: str | None = Query(default=None, description="Filter by company size"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> PaginatedCompanyResponse:
    """
    Search companies endpoint.
    """
    return await company_service.search_and_list_companies(
        db=db,
        page=page,
        size=size,
        search=q,
        sort=sort,
        order=order,
        industry=industry,
        location=location,
        company_size=company_size
    )


@router.get(
    "",
    response_model=PaginatedCompanyResponse,
    status_code=status.HTTP_200_OK,
    summary="List All Companies",
    description="Lists active companies with support for pagination, searching, filtering, and sorting."
)
async def list_companies(
    page: int = Query(default=1, ge=1, description="Page number"),
    size: int = Query(default=10, ge=1, le=100, description="Items per page (alias for size)"),
    limit: int | None = Query(default=None, ge=1, le=100, description="Alias for size"),
    offset: int | None = Query(default=None, ge=0, description="Offset override"),
    search: str | None = Query(default=None, description="Search term across fields"),
    sort: str = Query(default="created_at", description="Sort field (created_at, name, industry, etc.)"),
    order: str = Query(default="desc", pattern="^(asc|desc)$", description="Sort direction (asc/desc)"),
    industry: str | None = Query(default=None, description="Filter by industry"),
    location: str | None = Query(default=None, description="Filter by location"),
    company_size: str | None = Query(default=None, description="Filter by company size"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> PaginatedCompanyResponse:
    """
    List companies endpoint with flexible pagination params.
    """
    # Support limit / offset overrides if provided
    effective_size = limit if limit is not None else size
    effective_page = (offset // effective_size + 1) if offset is not None and effective_size > 0 else page

    return await company_service.search_and_list_companies(
        db=db,
        page=effective_page,
        size=effective_size,
        search=search,
        sort=sort,
        order=order,
        industry=industry,
        location=location,
        company_size=company_size
    )


@router.get(
    "/me",
    response_model=CompanyResponse | None,
    status_code=status.HTTP_200_OK,
    summary="Get My Company",
    description="Retrieves the company owned/created by the logged-in recruiter."
)
async def get_my_company(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_recruiter)
) -> CompanyResponse | None:
    """
    Get logged-in recruiter's company.
    """
    return await company_service.get_my_company(db=db, current_user=current_user)


@router.get(
    "/{company_id}",
    response_model=CompanyResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Company by ID",
    description="Retrieves company details by UUID."
)
async def get_company(
    company_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> CompanyResponse:
    """
    Get company details endpoint.
    """
    return await company_service.get_company_by_id(db=db, company_id=company_id)


@router.put(
    "/{company_id}",
    response_model=CompanyResponse,
    status_code=status.HTTP_200_OK,
    summary="Update Company",
    description="Updates existing company details. Requires Admin role or ownership (created_by Recruiter)."
)
async def update_company(
    company_id: str,
    update_data: CompanyUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> CompanyResponse:
    """
    Update company endpoint.
    """
    return await company_service.update_company(
        db=db,
        company_id=company_id,
        update_data=update_data,
        current_user=current_user
    )


@router.delete(
    "/{company_id}",
    status_code=status.HTTP_200_OK,
    summary="Soft Delete Company",
    description="Soft deletes a company. Requires Admin role or ownership (created_by Recruiter)."
)
async def delete_company(
    company_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> dict[str, str]:
    """
    Soft delete company endpoint.
    """
    return await company_service.soft_delete_company(
        db=db,
        company_id=company_id,
        current_user=current_user
    )
