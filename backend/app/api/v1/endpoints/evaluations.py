"""Stage 2 cross-candidate Evaluation Comparison API routes."""

from fastapi import APIRouter, Depends, File, Query, Request, UploadFile, status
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
from app.services.evaluation_integrity.full_comparison import (
    FullComparisonRequest,
    FullComparisonResponse,
    ResumeExtractResponse,
    extract_resume_text_from_bytes,
    run_full_candidate_comparison,
)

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


@router.get(
    "/suggested-comparisons",
    status_code=status.HTTP_200_OK,
    summary="List comparable candidate pairs based on role, rubric version, and round",
)
def suggested_comparisons_endpoint(
    role_id: str | None = Query(default=None),
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
) -> dict:
    import uuid
    from app.services.evaluation_integrity.intake import get_suggested_comparisons

    parsed_role_id = uuid.UUID(role_id) if role_id else None
    return get_suggested_comparisons(db, role_id=parsed_role_id, limit=limit)


@router.post(
    "/extract-resume",
    response_model=ResumeExtractResponse,
    status_code=status.HTTP_200_OK,
    summary="Extract text, experience years, and skills from a PDF, DOCX, TXT, or MD resume",
)
async def extract_resume_endpoint(
    file: UploadFile = File(...),
) -> ResumeExtractResponse:
    content = await file.read()
    return extract_resume_text_from_bytes(file.filename or "resume.txt", content)


@router.post(
    "/compare-candidates-full",
    response_model=FullComparisonResponse,
    status_code=status.HTTP_200_OK,
    summary="Analyze resumes, transcripts, and remarks for two candidates and return comparative charts & Clara's take",
)
def compare_candidates_full_endpoint(
    payload: FullComparisonRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> FullComparisonResponse:
    override = request.app.dependency_overrides.get(get_active_ai_provider)
    provider_resolver = override if override is not None else lambda: get_active_ai_provider(settings)
    return run_full_candidate_comparison(db, payload=payload, ai_provider_resolver=provider_resolver)
