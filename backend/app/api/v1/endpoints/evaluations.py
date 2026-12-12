"""Stage 2 cross-candidate Evaluation Comparison API routes."""

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.schemas.evaluation_integrity import (
    CompareEvaluationsRequest,
    EvaluationComparisonResponse,
)
from app.services.ai.base import AIProvider
from app.services.ai.factory import get_ai_provider
from app.services.evaluation_integrity.analyzer import compare_evaluations

router = APIRouter(prefix="/evaluations", tags=["evaluations"])


def get_active_ai_provider(settings: Settings = Depends(get_settings)) -> AIProvider:
    """FastAPI dependency returning the configured AIProvider (overridable in tests)."""
    return get_ai_provider(settings)


@router.post(
    "/compare",
    response_model=EvaluationComparisonResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Compare evaluator feedback across two candidates against shared rubric evidence",
)
def compare_evaluations_endpoint(
    payload: CompareEvaluationsRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> EvaluationComparisonResponse:
    """Compare two interviews/evaluations and persist paired-evidence findings."""
    override = request.app.dependency_overrides.get(get_active_ai_provider)
    provider_resolver = override if override is not None else lambda: get_active_ai_provider(settings)
    return compare_evaluations(db, payload=payload, ai_provider_resolver=provider_resolver)
