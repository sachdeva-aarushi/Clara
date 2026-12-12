"""Cross-stage Finding query and human-review API routes."""

import uuid

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.role_integrity import (
    FindingListResponse,
    FindingResponse,
    FindingReviewRequest,
)
from app.services.role_integrity.auditor import list_findings, review_finding

router = APIRouter(prefix="/findings", tags=["findings"])


@router.get(
    "",
    response_model=FindingListResponse,
    status_code=status.HTTP_200_OK,
    summary="List evidence-linked findings",
)
def list_findings_endpoint(
    role_id: uuid.UUID | None = Query(default=None),
    interview_id: uuid.UUID | None = Query(default=None),
    comparison_id: uuid.UUID | None = Query(default=None),
    stage: str | None = Query(default=None),
    review_status: str | None = Query(default=None),
    severity: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> FindingListResponse:
    """Filter and return persisted findings."""
    return list_findings(
        db,
        role_id=role_id,
        interview_id=interview_id,
        comparison_id=comparison_id,
        stage=stage,
        review_status=review_status,
        severity=severity,
    )


@router.patch(
    "/{finding_id}",
    response_model=FindingResponse,
    status_code=status.HTTP_200_OK,
    summary="Record human review status and rationale on a finding",
)
def review_finding_endpoint(
    finding_id: uuid.UUID,
    payload: FindingReviewRequest,
    db: Session = Depends(get_db),
) -> FindingResponse:
    """Update finding review disposition and log an append-only AuditEvent."""
    return review_finding(session=db, finding_id=finding_id, payload=payload)
