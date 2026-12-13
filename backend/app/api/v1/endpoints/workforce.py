"""Workforce Equity Intelligence API routes."""

import uuid

from fastapi import APIRouter, Body, Depends, File, Form, Request, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.schemas.workforce_equity import (
    FullWorkforceIntelligenceResponse,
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
from app.services.workforce_equity.csv_intake import (
    DatasetType,
    WorkforceAnalyzeImportsResponse,
    WorkforceImportCommitRequest,
    WorkforceImportListResponse,
    WorkforceImportSummary,
    analyze_workforce_imports,
    archive_workforce_import,
    commit_csv_import,
    delete_workforce_import,
    list_workforce_imports,
    preview_csv_import,
)
from app.services.workforce_equity.historical_intelligence import compute_full_workforce_intelligence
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
    "/full-intelligence",
    response_model=FullWorkforceIntelligenceResponse,
    status_code=status.HTTP_200_OK,
    summary="Compute unified Workforce Equity & Historical Intelligence dashboard metrics",
)
def full_intelligence_endpoint(
    payload: WorkforceAnalyticsRequest | None = Body(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> FullWorkforceIntelligenceResponse:
    """Compute all Workforce Equity, Compensation, Leadership Pipeline, Promotion, and Historical Trends."""
    return compute_full_workforce_intelligence(db, payload or WorkforceAnalyticsRequest(), settings)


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


@router.get(
    "/imports",
    response_model=WorkforceImportListResponse,
    status_code=status.HTTP_200_OK,
    summary="List uploaded workforce CSV datasets and active versions",
)
def list_workforce_imports_endpoint(
    db: Session = Depends(get_db),
) -> WorkforceImportListResponse:
    return list_workforce_imports(db)


@router.post(
    "/imports/preview",
    response_model=WorkforceImportSummary,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a workforce CSV, auto-map columns, validate, and preview rows",
)
async def preview_workforce_import_endpoint(
    dataset_type: DatasetType = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> WorkforceImportSummary:
    content = await file.read()
    return preview_csv_import(db, dataset_type=dataset_type, filename=file.filename or "upload.csv", content=content)


@router.post(
    "/imports/{import_id}/commit",
    response_model=WorkforceImportSummary,
    status_code=status.HTTP_200_OK,
    summary="Confirm column mapping and activate a versioned workforce CSV import",
)
def commit_workforce_import_endpoint(
    import_id: uuid.UUID,
    payload: WorkforceImportCommitRequest,
    db: Session = Depends(get_db),
) -> WorkforceImportSummary:
    return commit_csv_import(db, import_id=import_id, payload=payload)


@router.post(
    "/imports/{import_id}/archive",
    response_model=WorkforceImportSummary,
    status_code=status.HTTP_200_OK,
    summary="Archive a workforce CSV import record",
)
def archive_workforce_import_endpoint(
    import_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> WorkforceImportSummary:
    return archive_workforce_import(db, import_id=import_id)


@router.delete(
    "/imports/{import_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a workforce CSV import record",
)
def delete_workforce_import_endpoint(
    import_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> dict[str, str]:
    return delete_workforce_import(db, import_id=import_id)


@router.post(
    "/imports/analyze",
    response_model=WorkforceAnalyzeImportsResponse,
    status_code=status.HTTP_200_OK,
    summary="Join active roster, compensation, and progression CSVs by employee_id and refresh analytics",
)
def analyze_workforce_imports_endpoint(
    db: Session = Depends(get_db),
) -> WorkforceAnalyzeImportsResponse:
    return analyze_workforce_imports(db)
