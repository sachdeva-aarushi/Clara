"""Hiring Operations Overview API endpoint."""

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.schemas.overview import HiringOperationsOverviewResponse
from app.services.overview import get_hiring_operations_overview

router = APIRouter(prefix="/overview", tags=["overview"])


@router.get(
    "",
    response_model=HiringOperationsOverviewResponse,
    status_code=status.HTTP_200_OK,
    summary="Consolidated Hiring Operations Overview metrics and activity",
)
def get_overview_endpoint(
    department: str | None = Query(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> HiringOperationsOverviewResponse:
    """Return real-time hiring operations KPIs, pipeline tables, integrity alerts, and aggregate composition."""
    return get_hiring_operations_overview(
        db,
        settings=settings,
        department=department,
    )
