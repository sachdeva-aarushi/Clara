"""Health check endpoint."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.db.session import check_database_health
from app.schemas.health import AIHealthSchema, DatabaseHealthSchema, HealthResponse
from app.services.ai import get_ai_health_status

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse, summary="Service health check")
def read_health(settings: Settings = Depends(get_settings)) -> HealthResponse:
    """Report service, database connectivity, and AI configuration status."""
    db_status, db_detail = check_database_health(settings)
    ai_status = get_ai_health_status(settings)
    overall_status = "ok" if db_status == "connected" else "degraded"

    return HealthResponse(
        status=overall_status,
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        demo_mode=settings.demo_mode,
        timestamp=datetime.now(timezone.utc),
        database=DatabaseHealthSchema(status=db_status, detail=db_detail),
        ai=AIHealthSchema(
            provider=ai_status.provider,
            model=ai_status.model,
            configured=ai_status.configured,
        ),
    )
