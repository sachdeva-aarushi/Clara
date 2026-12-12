"""Persisted notifications API route."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.schemas.notifications import NotificationListResponse
from app.services.notifications import get_persisted_notifications

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get(
    "",
    response_model=NotificationListResponse,
    status_code=status.HTTP_200_OK,
    summary="List actionable notifications backed by persisted findings and pending reviews",
)
def list_notifications_endpoint(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> NotificationListResponse:
    return get_persisted_notifications(db, settings=settings)
