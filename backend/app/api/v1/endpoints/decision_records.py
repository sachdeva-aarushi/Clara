"""Stage 3 Decision Transparency API routes."""

import uuid

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.schemas.decision_records import (
    CandidateExplanationResponse,
    DecisionRecordCreateRequest,
    DecisionRecordDetailResponse,
    DecisionRecordDraftUpdateRequest,
    DecisionRecordListResponse,
    DecisionRecordSignOffRequest,
)
from app.services.ai.base import AIProvider
from app.services.ai.factory import get_ai_provider
from app.services.decision_records.compiler import (
    compile_decision_record,
    get_decision_record_detail,
    get_gated_candidate_explanation,
    list_decision_records,
    save_decision_review_draft,
    sign_off_decision_record,
)

router = APIRouter(prefix="/decision-records", tags=["decision-records"])


def get_active_ai_provider(settings: Settings = Depends(get_settings)) -> AIProvider:
    """FastAPI dependency returning the configured AIProvider (overridable in tests)."""
    return get_ai_provider(settings)


@router.get(
    "",
    response_model=DecisionRecordListResponse,
    status_code=status.HTTP_200_OK,
    summary="List compiled decision records",
)
def list_decision_records_endpoint(
    role_id: uuid.UUID | None = Query(default=None),
    interview_id: uuid.UUID | None = Query(default=None),
    candidate_id: uuid.UUID | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
) -> DecisionRecordListResponse:
    """List persisted decision records ordered newest first."""
    return list_decision_records(
        db,
        role_id=role_id,
        interview_id=interview_id,
        candidate_id=candidate_id,
        status=status_filter,
    )


@router.post(
    "",
    response_model=DecisionRecordDetailResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Compile an evidence-grounded decision record for human sign-off",
)
def create_decision_record_endpoint(
    payload: DecisionRecordCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> DecisionRecordDetailResponse:
    """Compile role, interview, evaluation, and finding evidence into a DecisionRecord."""
    override = request.app.dependency_overrides.get(get_active_ai_provider)
    provider_resolver = override if override is not None else lambda: get_active_ai_provider(settings)
    return compile_decision_record(
        db,
        payload=payload,
        ai_provider_resolver=provider_resolver,
    )


@router.get(
    "/{record_id}",
    response_model=DecisionRecordDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Retrieve a decision record with live completeness and audit trail",
)
def get_decision_record_endpoint(
    record_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> DecisionRecordDetailResponse:
    """Return full compiled decision record detail."""
    return get_decision_record_detail(db, record_id)


@router.post(
    "/{record_id}/sign-off",
    response_model=DecisionRecordDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Human sign-off approval or change request on a decision record",
)
def sign_off_decision_record_endpoint(
    record_id: uuid.UUID,
    payload: DecisionRecordSignOffRequest,
    db: Session = Depends(get_db),
) -> DecisionRecordDetailResponse:
    """Record final human sign-off or request changes, appending an AuditEvent."""
    return sign_off_decision_record(db, record_id=record_id, payload=payload)


@router.post(
    "/{record_id}/review-draft",
    response_model=DecisionRecordDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Save in-progress human review edits (Under Human Review state)",
)
def save_decision_review_draft_endpoint(
    record_id: uuid.UUID,
    payload: DecisionRecordDraftUpdateRequest,
    db: Session = Depends(get_db),
) -> DecisionRecordDetailResponse:
    return save_decision_review_draft(db, record_id=record_id, payload=payload)


@router.get(
    "/{record_id}/candidate-explanation",
    response_model=CandidateExplanationResponse,
    status_code=status.HTTP_200_OK,
    summary="Retrieve gated candidate-facing explanation (locked until human approval)",
)
def get_candidate_explanation_endpoint(
    record_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> CandidateExplanationResponse:
    return get_gated_candidate_explanation(db, record_id)
