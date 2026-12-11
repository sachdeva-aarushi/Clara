"""Stage 1 Role Integrity API routes."""

import json
import uuid

from fastapi import APIRouter, Depends, Request, status
from pydantic import ValidationError as PydanticValidationError
from sqlalchemy.orm import Session
from starlette.datastructures import UploadFile as StarletteUploadFile

from app.core.config import Settings, get_settings
from app.core.exceptions import ValidationError
from app.db.session import get_db
from app.schemas.role_integrity import (
    RoleApproveRequest,
    RoleAuditJsonRequest,
    RoleDetailResponse,
    RoleListResponse,
)
from app.services.ai.base import AIProvider
from app.services.ai.factory import get_ai_provider
from app.services.role_integrity.auditor import (
    approve_role,
    audit_role_description,
    extract_uploaded_txt,
    get_role_detail,
    list_roles,
)

router = APIRouter(prefix="/roles", tags=["roles"])


def get_active_ai_provider(settings: Settings = Depends(get_settings)) -> AIProvider:
    """FastAPI dependency returning the configured AIProvider (overridable in tests)."""
    return get_ai_provider(settings)


@router.post(
    "/audit",
    response_model=RoleDetailResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Audit a job description and generate competency rubric and findings",
)
async def audit_role_endpoint(
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    ai_provider: AIProvider = Depends(get_active_ai_provider),
) -> RoleDetailResponse:
    """Ingest pasted or .txt uploaded job description and run Stage 1 role audit."""
    content_type = (request.headers.get("content-type") or "").lower()

    if "multipart/form-data" in content_type or "application/x-www-form-urlencoded" in content_type:
        form = await request.form()
        title = str(form.get("title") or "")
        role_family = str(form.get("role_family") or "")
        seniority = str(form.get("seniority") or "")
        pasted_jd = form.get("job_description")
        upload = form.get("file")

        if isinstance(upload, StarletteUploadFile):
            job_description = await extract_uploaded_txt(upload, settings.max_upload_mb)
        elif isinstance(pasted_jd, str):
            job_description = pasted_jd
        else:
            job_description = ""
    else:
        try:
            raw_json = await request.json()
        except (json.JSONDecodeError, ValueError) as exc:
            raise ValidationError("Request body must be valid JSON or multipart form data.") from exc

        try:
            parsed = RoleAuditJsonRequest.model_validate(raw_json)
        except PydanticValidationError as exc:
            raise ValidationError(
                "Role audit request failed schema validation.",
                details=exc.errors(),
            ) from exc

        title = parsed.title
        role_family = parsed.role_family
        seniority = parsed.seniority
        job_description = parsed.job_description

    return audit_role_description(
        session=db,
        ai_provider=ai_provider,
        settings=settings,
        title=title,
        role_family=role_family,
        seniority=seniority,
        job_description=job_description,
    )


@router.get(
    "",
    response_model=RoleListResponse,
    status_code=status.HTTP_200_OK,
    summary="List persisted roles for Northstar Technologies",
)
def list_roles_endpoint(db: Session = Depends(get_db)) -> RoleListResponse:
    """List audited and approved roles ordered newest first."""
    return list_roles(db)


@router.get(
    "/{role_id}",
    response_model=RoleDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Get audited role details, rubric version, findings, and audit trail",
)
def get_role_endpoint(
    role_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> RoleDetailResponse:
    """Return full details for a persisted Role."""
    return get_role_detail(db, role_id)


@router.post(
    "/{role_id}/approve",
    response_model=RoleDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Human approve and save revised role brief and rubric",
)
def approve_role_endpoint(
    role_id: uuid.UUID,
    payload: RoleApproveRequest,
    db: Session = Depends(get_db),
) -> RoleDetailResponse:
    """Persist human-reviewed role wording and rubric, mark approved, and append AuditEvent."""
    return approve_role(session=db, role_id=role_id, payload=payload)
