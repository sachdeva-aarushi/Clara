"""Workforce Equity Intelligence API routes."""

from fastapi import APIRouter, Body, Depends, Request, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.schemas.workforce_equity import (
    PayGapAnalyticsResponse,
    RepresentationAnalyticsResponse,
    WorkforceAnalyticsRequest,
    WorkforceExplainResponse,
    WorkforceIntelligenceResponse,
)
from app.services.ai.base import AIProvider
from app.services.ai.factory import get_ai_provider
from app.services.workforce_equity.analytics import (
    compute_pay_gap_analytics,
    compute_representation_analytics,
    explain_workforce_analytics,
)
from app.services.workforce_equity.intelligence import compute_workforce_intelligence

router = APIRouter(prefix="/workforce", tags=["workforce-equity"])


def get_active_ai_provider(settings: Settings = Depends(get_settings)) -> AIProvider:
    """FastAPI dependency returning the configured AIProvider (overridable in tests)."""
    return get_ai_provider(settings)


@router.post(
    "/pay-gap",
    response_model=PayGapAnalyticsResponse,
    status_code=status.HTTP_200_OK,
    summary="Compute deterministic raw and like-for-like pay-gap metrics",
)
def pay_gap_endpoint(
    payload: WorkforceAnalyticsRequest | None = Body(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> PayGapAnalyticsResponse:
    """Compute raw and like-for-like compensation metrics in Python/Pandas."""
    return compute_pay_gap_analytics(db, payload or WorkforceAnalyticsRequest(), settings)


@router.post(
    "/representation",
    response_model=RepresentationAnalyticsResponse,
    status_code=status.HTTP_200_OK,
    summary="Compute deterministic representation, promotion, retention, and funnel metrics",
)
def representation_endpoint(
    payload: WorkforceAnalyticsRequest | None = Body(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> RepresentationAnalyticsResponse:
    """Compute leadership representation, progression, and hiring-funnel metrics in Python/Pandas."""
    return compute_representation_analytics(db, payload or WorkforceAnalyticsRequest(), settings)


@router.post(
    "/intelligence",
    response_model=WorkforceIntelligenceResponse,
    status_code=status.HTTP_200_OK,
    summary="Compute base-vs-bonus, department/family representation, leadership tiers, and deterministic findings",
)
def intelligence_endpoint(
    payload: WorkforceAnalyticsRequest | None = Body(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> WorkforceIntelligenceResponse:
    """Compute extended deterministic Workforce Equity & Intelligence metrics in Python/Pandas."""
    return compute_workforce_intelligence(db, payload or WorkforceAnalyticsRequest(), settings)


@router.post(
    "/explain",
    response_model=WorkforceExplainResponse,
    status_code=status.HTTP_200_OK,
    summary="Generate plain-language narrative strictly from computed workforce metrics",
)
def explain_workforce_endpoint(
    request: Request,
    payload: WorkforceAnalyticsRequest | None = Body(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> WorkforceExplainResponse:
    """Compute deterministic workforce metrics first, then draft plain-language summary via Groq."""
    override = request.app.dependency_overrides.get(get_active_ai_provider)
    provider_resolver = override if override is not None else lambda: get_active_ai_provider(settings)
    return explain_workforce_analytics(
        db,
        payload=payload or WorkforceAnalyticsRequest(),
        settings=settings,
        ai_provider_resolver=provider_resolver,
    )
