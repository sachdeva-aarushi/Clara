"""Stage 1 Role Integrity orchestration and persistence services."""

from collections.abc import Callable
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
import uuid

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import Settings
from app.core.exceptions import AIProviderError, NotFoundError, ValidationError
from app.models.audit_event import AuditEvent
from app.models.finding import Finding
from app.models.organization import Organization
from app.models.role import Role
from app.schemas.role_integrity import (
    AuditEventResponse,
    CompetencyMapping,
    FindingListResponse,
    FindingResponse,
    FindingReviewRequest,
    RoleApproveRequest,
    RoleAuditLLMOutput,
    RoleDetailResponse,
    RoleDraftSaveRequest,
    RoleExtractionData,
    RoleListResponse,
    RoleManagementItem,
    RoleRubric,
    RoleSummary,
    RoleWorkspaceResponse,
    RoleWorkspaceSummary,
)
from app.seed.run import (
    DEMO_ORGANIZATION_INDUSTRY,
    DEMO_ORGANIZATION_NAME,
    DEMO_ORGANIZATION_SLUG,
)
from app.services.ai.base import AIProvider
from app.services.role_integrity.prompts import (
    ROLE_AUDIT_SYSTEM_PROMPT,
    build_role_audit_user_prompt,
)
from app.services.role_integrity.span_verifier import (
    normalize_source_text,
    verify_llm_output_spans,
)

MIN_JOB_DESCRIPTION_CHARS = 50
MAX_JOB_DESCRIPTION_CHARS = 50_000
_ALLOWED_UPLOAD_CONTENT_TYPES = {"", "text/plain", "application/octet-stream"}


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _get_or_create_demo_organization(session: Session) -> Organization:
    organization = session.scalar(
        select(Organization).where(Organization.slug == DEMO_ORGANIZATION_SLUG)
    )
    if organization is None:
        organization = Organization(
            name=DEMO_ORGANIZATION_NAME,
            slug=DEMO_ORGANIZATION_SLUG,
            industry=DEMO_ORGANIZATION_INDUSTRY,
            is_demo=True,
        )
        session.add(organization)
        session.flush()
    return organization


async def extract_uploaded_txt(file: UploadFile, max_upload_mb: int) -> str:
    """Validate and decode an uploaded .txt job description file."""
    filename = (file.filename or "").strip()
    if not filename or Path(filename).suffix.lower() != ".txt":
        raise ValidationError(
            "Only plain-text .txt job description files are supported.",
            details={"filename": filename or None},
        )

    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type not in _ALLOWED_UPLOAD_CONTENT_TYPES:
        raise ValidationError(
            "Uploaded file must have a text/plain content type.",
            details={"content_type": file.content_type},
        )

    max_bytes = max(1, max_upload_mb) * 1024 * 1024
    try:
        raw_bytes = await file.read(max_bytes + 1)
    finally:
        await file.close()
    if len(raw_bytes) > max_bytes:
        raise ValidationError(
            f"Uploaded file exceeds the {max_upload_mb} MB limit.",
            details={"max_upload_mb": max_upload_mb},
        )
    if not raw_bytes:
        raise ValidationError("Uploaded .txt file is empty.")
    if b"\x00" in raw_bytes:
        raise ValidationError("Uploaded .txt file contains invalid binary null bytes.")

    try:
        decoded = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise ValidationError(
            "Uploaded .txt file must be valid UTF-8 encoded text."
        ) from exc

    normalized = normalize_source_text(decoded)
    if not normalized:
        raise ValidationError("Uploaded .txt file is empty.")
    return normalized


def validate_role_metadata_and_text(
    *,
    title: str,
    role_family: str,
    seniority: str,
    job_description: str,
) -> tuple[str, str, str, str]:
    """Validate and normalize role metadata and job description text."""
    clean_title = title.strip()
    clean_family = role_family.strip()
    clean_seniority = seniority.strip()
    clean_jd = normalize_source_text(job_description)

    errors: list[dict[str, Any]] = []
    if not (2 <= len(clean_title) <= 200):
        errors.append({"field": "title", "message": "Title must be 2 to 200 characters."})
    if not (2 <= len(clean_family) <= 120):
        errors.append(
            {"field": "role_family", "message": "Role family must be 2 to 120 characters."}
        )
    if not (2 <= len(clean_seniority) <= 80):
        errors.append(
            {"field": "seniority", "message": "Seniority must be 2 to 80 characters."}
        )
    if len(clean_jd) < MIN_JOB_DESCRIPTION_CHARS:
        errors.append(
            {
                "field": "job_description",
                "message": (
                    f"Job description must be at least {MIN_JOB_DESCRIPTION_CHARS} characters."
                ),
            }
        )
    elif len(clean_jd) > MAX_JOB_DESCRIPTION_CHARS:
        errors.append(
            {
                "field": "job_description",
                "message": (
                    f"Job description must not exceed {MAX_JOB_DESCRIPTION_CHARS} characters."
                ),
            }
        )

    if errors:
        raise ValidationError("Role audit input failed validation.", details=errors)

    return clean_title, clean_family, clean_seniority, clean_jd


def _serialize_finding(finding: Finding) -> FindingResponse:
    return FindingResponse.model_validate(finding)


def _serialize_role_summary(role: Role) -> RoleSummary:
    findings = role.findings or []
    open_count = sum(1 for item in findings if item.review_status == "open")
    return RoleSummary(
        id=role.id,
        title=role.title,
        role_family=role.role_family,
        seniority=role.seniority,
        status=role.status,  # type: ignore[arg-type]
        rubric_version=role.rubric_version,
        finding_count=len(findings),
        open_finding_count=open_count,
        approved_by=role.approved_by,
        approved_at=role.approved_at,
        created_at=role.created_at,
        updated_at=role.updated_at,
    )


def _load_role_audit_events(session: Session, role: Role) -> list[AuditEventResponse]:
    events = session.scalars(
        select(AuditEvent)
        .where(
            AuditEvent.organization_id == role.organization_id,
            AuditEvent.entity_type == "role",
            AuditEvent.entity_id == str(role.id),
        )
        .order_by(AuditEvent.created_at.asc())
    ).all()
    return [AuditEventResponse.model_validate(event) for event in events]


def _serialize_role_detail(session: Session, role: Role) -> RoleDetailResponse:
    summary = _serialize_role_summary(role)
    return RoleDetailResponse(
        **summary.model_dump(),
        organization_id=role.organization_id,
        original_description=role.original_description,
        revised_description=role.revised_description,
        ai_provider=role.ai_provider,
        ai_model=role.ai_model,
        approval_notes=role.approval_notes,
        extracted_data=RoleExtractionData.model_validate(role.extracted_data),
        competencies=[CompetencyMapping.model_validate(item) for item in role.competencies],
        rubric=RoleRubric.model_validate(role.rubric),
        findings=[
            _serialize_finding(f)
            for f in role.findings
            if f.stage == "role_integrity"
        ],
        audit_events=_load_role_audit_events(session, role),
    )


def audit_role_description(
    *,
    session: Session,
    ai_provider: AIProvider,
    settings: Settings,
    title: str,
    role_family: str,
    seniority: str,
    job_description: str,
) -> RoleDetailResponse:
    """Run AI-assisted JD extraction/audit, verify source spans, and persist Role + Findings."""
    clean_title, clean_family, clean_seniority, clean_jd = validate_role_metadata_and_text(
        title=title,
        role_family=role_family,
        seniority=seniority,
        job_description=job_description,
    )

    user_prompt = build_role_audit_user_prompt(
        title=clean_title,
        role_family=clean_family,
        seniority=clean_seniority,
        job_description=clean_jd,
    )

    llm_output = ai_provider.generate_structured(
        ROLE_AUDIT_SYSTEM_PROMPT,
        user_prompt,
        RoleAuditLLMOutput,
        temperature=0.1,
    )
    try:
        verified = verify_llm_output_spans(clean_jd, llm_output)
    except AIProviderError as first_err:
        details = first_err.details if isinstance(first_err.details, dict) else {}
        unmatched = details.get("unmatched_excerpt")
        if not unmatched:
            raise
        retry_prompt = (
            f"{user_prompt}\n\n"
            "CORRECTION REQUIRED: Your previous response used an excerpt that does not appear "
            f"verbatim in the job description: {unmatched!r}. "
            "Regenerate the JSON so EVERY excerpt is an exact contiguous substring copied "
            "character-for-character from inside ---BEGIN JOB DESCRIPTION--- ... ---END JOB DESCRIPTION---."
        )
        llm_output = ai_provider.generate_structured(
            ROLE_AUDIT_SYSTEM_PROMPT,
            retry_prompt,
            RoleAuditLLMOutput,
            temperature=0.0,
        )
        verified = verify_llm_output_spans(clean_jd, llm_output)

    organization = _get_or_create_demo_organization(session)
    role_id = uuid.uuid4()
    role = Role(
        id=role_id,
        organization_id=organization.id,
        title=llm_output.updated_role_title.strip(),
        role_family=clean_family,
        seniority=llm_output.updated_seniority.strip(),
        original_description=clean_jd,
        revised_description=verified.revised_description,
        extracted_data=verified.extracted_data.model_dump(),
        competencies=[c.model_dump() for c in verified.competencies],
        rubric=verified.rubric.model_dump(),
        rubric_version=verified.rubric.version,
        status="draft_audited",
        ai_provider=ai_provider.provider_name,
        ai_model=ai_provider.model_name,
    )
    session.add(role)
    session.flush()

    for finding_input in verified.findings:
        session.add(
            Finding(
                organization_id=organization.id,
                role_id=role.id,
                stage="role_integrity",
                category=finding_input.category,
                severity=finding_input.severity,
                source_type="job_description",
                source_record_id=str(role.id),
                excerpt=finding_input.excerpt,
                char_start=finding_input.char_start,
                char_end=finding_input.char_end,
                rationale=finding_input.rationale,
                suggested_revision=finding_input.suggested_revision,
                review_status="open",
            )
        )

    session.add(
        AuditEvent(
            organization_id=organization.id,
            actor="system:role_integrity_auditor",
            entity_type="role",
            entity_id=str(role.id),
            action="audited",
            details={
                "title": role.title,
                "role_family": role.role_family,
                "seniority": role.seniority,
                "rubric_version": role.rubric_version,
                "finding_count": len(verified.findings),
                "ai_provider": ai_provider.provider_name,
                "ai_model": ai_provider.model_name,
                "demo_mode": settings.demo_mode,
            },
        )
    )
    session.commit()

    persisted_role = session.scalar(
        select(Role).options(selectinload(Role.findings)).where(Role.id == role.id)
    )
    assert persisted_role is not None
    return _serialize_role_detail(session, persisted_role)


def list_roles(session: Session) -> RoleListResponse:
    """List persisted roles for Northstar Technologies ordered newest first."""
    organization = session.scalar(
        select(Organization).where(Organization.slug == DEMO_ORGANIZATION_SLUG)
    )
    if organization is None:
        return RoleListResponse(items=[], total=0)

    roles = session.scalars(
        select(Role)
        .options(selectinload(Role.findings))
        .where(Role.organization_id == organization.id)
        .order_by(Role.created_at.desc())
    ).all()
    items = [_serialize_role_summary(role) for role in roles]
    return RoleListResponse(items=items, total=len(items))


def get_role_detail(session: Session, role_id: uuid.UUID) -> RoleDetailResponse:
    """Retrieve a single persisted Role with findings and audit trail."""
    role = session.scalar(
        select(Role).options(selectinload(Role.findings)).where(Role.id == role_id)
    )
    if role is None:
        raise NotFoundError(
            "Role not found.",
            details={"role_id": str(role_id)},
        )
    return _serialize_role_detail(session, role)


def approve_role(
    session: Session,
    *,
    role_id: uuid.UUID,
    payload: RoleApproveRequest,
) -> RoleDetailResponse:
    """Persist human-reviewed brief/rubric updates, mark role approved, and log AuditEvent."""
    role = session.scalar(
        select(Role).options(selectinload(Role.findings)).where(Role.id == role_id)
    )
    if role is None:
        raise NotFoundError(
            "Role not found.",
            details={"role_id": str(role_id)},
        )

    new_revised = normalize_source_text(payload.revised_description)
    revised_changed = new_revised != role.revised_description
    rubric_changed = False

    if payload.rubric is not None:
        incoming_rubric = payload.rubric.model_dump()
        existing_rubric = dict(role.rubric)
        # Compare content ignoring version header so version increments deterministically.
        incoming_body = {k: v for k, v in incoming_rubric.items() if k != "version"}
        existing_body = {k: v for k, v in existing_rubric.items() if k != "version"}
        rubric_changed = incoming_body != existing_body
        updated_rubric = incoming_rubric
    else:
        updated_rubric = dict(role.rubric)

    if revised_changed or rubric_changed or role.status == "approved":
        role.rubric_version += 1

    updated_rubric["version"] = role.rubric_version
    role.revised_description = new_revised
    role.rubric = updated_rubric
    role.status = "approved"
    role.approved_by = payload.reviewer_name
    role.approved_at = _utc_now()
    role.approval_notes = payload.approval_notes

    session.add(
        AuditEvent(
            organization_id=role.organization_id,
            actor=f"reviewer:{payload.reviewer_name}",
            entity_type="role",
            entity_id=str(role.id),
            action="approved",
            details={
                "rubric_version": role.rubric_version,
                "revised_description_changed": revised_changed,
                "rubric_changed": rubric_changed,
                "approval_notes": payload.approval_notes,
            },
        )
    )
    session.commit()

    refreshed = session.scalar(
        select(Role).options(selectinload(Role.findings)).where(Role.id == role.id)
    )
    assert refreshed is not None
    return _serialize_role_detail(session, refreshed)


def _run_structured_audit_with_retry(
    *,
    ai_provider: AIProvider,
    user_prompt: str,
    normalized_source: str,
) -> RoleAuditLLMOutput:
    llm_output = ai_provider.generate_structured(
        ROLE_AUDIT_SYSTEM_PROMPT,
        user_prompt,
        RoleAuditLLMOutput,
        temperature=0.1,
    )
    try:
        verify_llm_output_spans(normalized_source, llm_output)
        return llm_output
    except AIProviderError as first_err:
        details = first_err.details if isinstance(first_err.details, dict) else {}
        unmatched = details.get("unmatched_excerpt")
        if not unmatched:
            raise
        retry_prompt = (
            f"{user_prompt}\n\n"
            "CORRECTION REQUIRED: Your previous response used an excerpt that does not appear "
            f"verbatim in the job description: {unmatched!r}. "
            "Copy every excerpt strictly verbatim from the Original Job Description."
        )
        llm_output = ai_provider.generate_structured(
            ROLE_AUDIT_SYSTEM_PROMPT,
            retry_prompt,
            RoleAuditLLMOutput,
            temperature=0.0,
        )
        verify_llm_output_spans(normalized_source, llm_output)
        return llm_output


def list_findings(
    session: Session,
    *,
    role_id: uuid.UUID | None = None,
    interview_id: uuid.UUID | None = None,
    comparison_id: uuid.UUID | None = None,
    stage: str | None = None,
    review_status: str | None = None,
    severity: str | None = None,
) -> FindingListResponse:
    """List persisted findings filtered by role, interview, comparison, stage, status, or severity."""
    stmt = select(Finding).order_by(Finding.created_at.desc(), Finding.char_start.asc())
    if role_id is not None:
        stmt = stmt.where(Finding.role_id == role_id)
    if interview_id is not None:
        stmt = stmt.where(Finding.interview_id == interview_id)
    if comparison_id is not None:
        stmt = stmt.where(Finding.comparison_id == comparison_id)
    if stage:
        stmt = stmt.where(Finding.stage == stage)
    if review_status:
        stmt = stmt.where(Finding.review_status == review_status)
    if severity:
        stmt = stmt.where(Finding.severity == severity)

    findings = session.scalars(stmt).all()
    items = [_serialize_finding(f) for f in findings]
    return FindingListResponse(items=items, total=len(items))


def review_finding(
    session: Session,
    *,
    finding_id: uuid.UUID,
    payload: FindingReviewRequest,
) -> FindingResponse:
    """Record a human reviewer's disposition on a finding and log an AuditEvent."""
    finding = session.scalar(select(Finding).where(Finding.id == finding_id))
    if finding is None:
        raise NotFoundError(
            "Finding not found.",
            details={"finding_id": str(finding_id)},
        )

    previous_status = finding.review_status
    finding.review_status = payload.review_status
    finding.review_rationale = payload.review_rationale
    finding.reviewed_by = payload.reviewed_by
    finding.reviewed_at = _utc_now()

    session.add(
        AuditEvent(
            organization_id=finding.organization_id,
            actor=f"reviewer:{payload.reviewed_by}",
            entity_type="finding",
            entity_id=str(finding.id),
            action="reviewed",
            details={
                "role_id": str(finding.role_id) if finding.role_id else None,
                "previous_status": previous_status,
                "review_status": payload.review_status,
                "review_rationale": payload.review_rationale,
            },
        )
    )
    session.commit()
    session.refresh(finding)
    return _serialize_finding(finding)


def get_role_workspace(session: Session) -> RoleWorkspaceResponse:
    """Return JD management table, summary KPIs, findings breakdown, and priority queue."""
    from app.models.interview import Interview

    organization = session.scalar(
        select(Organization).where(Organization.slug == DEMO_ORGANIZATION_SLUG)
    )
    if organization is None:
        return RoleWorkspaceResponse(
            summary=RoleWorkspaceSummary(
                total_job_descriptions=0,
                published_roles=0,
                draft_roles=0,
                roles_requiring_review=0,
                high_priority_audits=0,
                findings_by_severity={"high": 0, "medium": 0, "low": 0},
                findings_by_category={},
            ),
            roles=[],
            priority_queue=[],
        )

    roles = list(
        session.scalars(
            select(Role)
            .options(selectinload(Role.findings), selectinload(Role.interviews))
            .where(Role.organization_id == organization.id)
            .order_by(Role.updated_at.desc())
        ).all()
    )

    now = _utc_now()
    management_items: list[RoleManagementItem] = []
    sev_counts: dict[str, int] = {"high": 0, "medium": 0, "low": 0}
    cat_counts: dict[str, int] = {}

    published_count = 0
    draft_count = 0
    needs_review_count = 0
    high_priority_count = 0

    for role in roles:
        findings = [f for f in (role.findings or []) if f.stage == "role_integrity"]
        open_findings = [f for f in findings if f.review_status == "open"]
        high_open = [f for f in open_findings if f.severity == "high"]
        med_open = [f for f in open_findings if f.severity == "medium"]
        active_interviews: list[Interview] = list(role.interviews or [])

        for f in findings:
            sev_counts[f.severity] = sev_counts.get(f.severity, 0) + 1
            cat_counts[f.category] = cat_counts.get(f.category, 0) + 1

        if role.status == "approved":
            if active_interviews:
                mgmt_status = "Published"
                published_count += 1
            else:
                mgmt_status = "Approved"
                published_count += 1
        elif open_findings:
            mgmt_status = "Needs Review"
            needs_review_count += 1
        else:
            mgmt_status = "Draft"
            draft_count += 1

        if high_open:
            integrity_status = "High Risk"
        elif open_findings:
            integrity_status = "Needs Review"
        else:
            integrity_status = "Clean"

        reasons: list[str] = []
        score = 0
        if high_open:
            score += len(high_open) * 25
            reasons.append(f"{len(high_open)} high-severity open finding(s)")
        if med_open:
            score += len(med_open) * 10
            reasons.append(f"{len(med_open)} medium-severity open finding(s)")
        if open_findings:
            score += len(open_findings) * 12
            if not high_open and not med_open:
                reasons.append(f"{len(open_findings)} unresolved finding(s)")
        if role.status != "approved":
            score += 15
            reasons.append("Rubric and revised JD pending human approval")
        if active_interviews:
            score += 10
            reasons.append(f"Active recruitment ({len(active_interviews)} candidate interview(s))")

        updated_at = role.updated_at
        if updated_at.tzinfo is None:
            updated_at = updated_at.replace(tzinfo=timezone.utc)
        age_days = max(0, (now - updated_at).days)
        if age_days >= 7 and (open_findings or role.status != "approved"):
            score += 10
            reasons.append(f"Last audited {age_days} days ago")
        elif not reasons:
            reasons.append("No unresolved findings; rubric approved")

        if score >= 35 or high_open:
            priority = "High"
            high_priority_count += 1
        elif score >= 15 or open_findings:
            priority = "Medium"
        else:
            priority = "Standard"

        hiring_manager = (
            role.approved_by
            if role.approved_by and role.approved_by != "system:seed"
            else f"{role.role_family} Hiring Lead"
        )

        management_items.append(
            RoleManagementItem(
                role_id=role.id,
                title=role.title,
                department=role.role_family,
                job_family=role.role_family,
                seniority=role.seniority,
                hiring_manager=hiring_manager,
                status=mgmt_status,
                raw_status=role.status,  # type: ignore[arg-type]
                last_audited_at=updated_at,
                integrity_status=integrity_status,
                priority=priority,
                priority_score=score,
                priority_reasons=reasons,
                finding_count=len(findings),
                open_finding_count=len(open_findings),
                high_severity_count=len(high_open),
                rubric_version=role.rubric_version,
            )
        )

    priority_queue = sorted(
        management_items,
        key=lambda item: (-item.priority_score, -item.open_finding_count, item.title),
    )

    return RoleWorkspaceResponse(
        summary=RoleWorkspaceSummary(
            total_job_descriptions=len(roles),
            published_roles=published_count,
            draft_roles=draft_count,
            roles_requiring_review=needs_review_count,
            high_priority_audits=high_priority_count,
            findings_by_severity=sev_counts,
            findings_by_category=cat_counts,
        ),
        roles=management_items,
        priority_queue=priority_queue,
    )


def save_role_draft(
    session: Session,
    *,
    role_id: uuid.UUID,
    payload: RoleDraftSaveRequest,
) -> RoleDetailResponse:
    """Save manual edits to revised_description as a draft and append an AuditEvent."""
    role = session.scalar(
        select(Role).options(selectinload(Role.findings)).where(Role.id == role_id)
    )
    if role is None:
        raise NotFoundError("Role not found.", details={"role_id": str(role_id)})

    new_revised = normalize_source_text(payload.revised_description)
    if len(new_revised) < 30:
        raise ValidationError("Revised description must be at least 30 characters.")

    role.revised_description = new_revised
    role.approval_notes = payload.notes
    if role.status == "approved":
        role.status = "draft_audited"
        role.rubric_version += 1

    session.add(
        AuditEvent(
            organization_id=role.organization_id,
            actor=f"reviewer:{payload.saved_by}",
            entity_type="role",
            entity_id=str(role.id),
            action="draft_saved",
            details={
                "rubric_version": role.rubric_version,
                "notes": payload.notes,
            },
        )
    )
    session.commit()

    refreshed = session.scalar(
        select(Role).options(selectinload(Role.findings)).where(Role.id == role.id)
    )
    assert refreshed is not None
    return _serialize_role_detail(session, refreshed)


def regenerate_role_audit(
    session: Session,
    *,
    ai_provider: AIProvider,
    settings: Settings,
    role_id: uuid.UUID,
) -> RoleDetailResponse:
    """Re-run Groq audit on original_description, increment rubric_version, and update verified findings."""
    role = session.scalar(
        select(Role).options(selectinload(Role.findings)).where(Role.id == role_id)
    )
    if role is None:
        raise NotFoundError("Role not found.", details={"role_id": str(role_id)})

    clean_jd = normalize_source_text(role.original_description)
    user_prompt = build_role_audit_user_prompt(
        title=role.title,
        role_family=role.role_family,
        seniority=role.seniority,
        job_description=clean_jd,
    )
    llm_output = ai_provider.generate_structured(
        ROLE_AUDIT_SYSTEM_PROMPT,
        user_prompt,
        RoleAuditLLMOutput,
        temperature=0.1,
    )
    try:
        verified = verify_llm_output_spans(clean_jd, llm_output)
    except AIProviderError as first_err:
        details = first_err.details if isinstance(first_err.details, dict) else {}
        unmatched = details.get("unmatched_excerpt")
        if not unmatched:
            raise
        retry_prompt = (
            f"{user_prompt}\n\n"
            "CORRECTION REQUIRED: Your previous response used an excerpt that does not appear "
            f"verbatim in the job description: {unmatched!r}. "
            "Every excerpt MUST be copied character-for-character from the job description."
        )
        retry_output = ai_provider.generate_structured(
            ROLE_AUDIT_SYSTEM_PROMPT,
            retry_prompt,
            RoleAuditLLMOutput,
            temperature=0.0,
        )
        verified = verify_llm_output_spans(clean_jd, retry_output)

    role.rubric_version += 1
    role.status = "draft_audited"
    role.title = llm_output.updated_role_title.strip()
    role.seniority = llm_output.updated_seniority.strip()
    role.revised_description = verified.revised_description
    role.extracted_data = verified.extracted_data.model_dump()
    role.competencies = [item.model_dump() for item in verified.competencies]
    updated_rubric = verified.rubric.model_dump()
    updated_rubric["version"] = role.rubric_version
    role.rubric = updated_rubric
    role.ai_provider = ai_provider.provider_name
    role.ai_model = ai_provider.model_name

    # Replace open Stage 1 findings with newly verified findings while preserving resolved history
    for existing in list(role.findings):
        if existing.stage == "role_integrity" and existing.review_status == "open":
            session.delete(existing)
    session.flush()

    for finding_input in verified.findings:
        session.add(
            Finding(
                organization_id=role.organization_id,
                role_id=role.id,
                stage="role_integrity",
                category=finding_input.category,
                severity=finding_input.severity,
                source_type="job_description",
                source_record_id=str(role.id),
                excerpt=finding_input.excerpt,
                char_start=finding_input.char_start,
                char_end=finding_input.char_end,
                rationale=finding_input.rationale,
                suggested_revision=finding_input.suggested_revision,
                review_status="open",
            )
        )

    session.add(
        AuditEvent(
            organization_id=role.organization_id,
            actor="system:role_integrity_auditor",
            entity_type="role",
            entity_id=str(role.id),
            action="regenerated",
            details={
                "title": role.title,
                "rubric_version": role.rubric_version,
                "finding_count": len(verified.findings),
                "ai_provider": ai_provider.provider_name,
                "ai_model": ai_provider.model_name,
                "demo_mode": settings.demo_mode,
            },
        )
    )
    session.commit()

    refreshed = session.scalar(
        select(Role).options(selectinload(Role.findings)).where(Role.id == role.id)
    )
    assert refreshed is not None
    return _serialize_role_detail(session, refreshed)


def revise_role_in_place(
    session: Session,
    role_id: uuid.UUID,
    *,
    instruction: str,
    revised_by: str,
    include_interview_questions: bool,
    settings: Settings,
    ai_provider_resolver: Callable[[], AIProvider],
) -> RoleDetailResponse:
    """Revise an existing JD in place using ONLY the original JD, metadata, and approved policy."""
    role = session.scalar(
        select(Role).options(selectinload(Role.findings)).where(Role.id == role_id)
    )
    if role is None:
        raise NotFoundError("Role not found.", details={"role_id": str(role_id)})

    ai_provider = ai_provider_resolver()

    # Load approved Northstar hiring policy ONLY (never interviews, transcripts, or remarks)
    policy_context = None
    try:
        from app.services.knowledge_base.service import search_knowledge_base

        hits = search_knowledge_base(
            session,
            query=f"job description rubric policy {role.title} {role.role_family}",
            organization_id=role.organization_id,
            top_k=2,
            doc_type="hiring_policy",
        )
        if hits:
            policy_context = "\n".join(h["content"][:400] for h in hits)
    except Exception:
        policy_context = None

    user_prompt = (
        build_role_audit_user_prompt(
            title=role.title,
            role_family=role.role_family,
            seniority=role.seniority,
            job_description=role.original_description,
            policy_context=policy_context,
        )
        + f"\n\nCurrent Revised Draft:\n{(role.revised_description or role.original_description)[:4000]}\n"
        + f"\nUser Modification Instruction (apply ONLY to JD clarity/requirements; ground all excerpts strictly in the Original Job Description): {instruction.strip()}"
    )

    llm_output = _run_structured_audit_with_retry(
        ai_provider=ai_provider,
        user_prompt=user_prompt,
        normalized_source=role.original_description,
    )

    role.title = llm_output.updated_role_title.strip()
    role.seniority = llm_output.updated_seniority.strip()
    role.revised_description = llm_output.revised_description.strip()
    role.rubric_version = role.rubric_version + 1
    role.rubric = {
        "version": role.rubric_version,
        "summary": llm_output.rubric_summary.strip(),
        "criteria": [
            {
                **c.model_dump(),
                "question_prompt": c.question_prompt if include_interview_questions else None,
            }
            for c in llm_output.rubric_criteria
        ],
        "interview_questions": (
            [c.question_prompt for c in llm_output.rubric_criteria if c.question_prompt]
            if include_interview_questions
            else []
        ),
    }
    role.updated_at = _utc_now()

    session.add(
        AuditEvent(
            organization_id=role.organization_id,
            actor=revised_by,
            entity_type="role",
            entity_id=str(role.id),
            action="revised",
            details={
                "instruction": instruction.strip(),
                "rubric_version": role.rubric_version,
                "ai_provider": ai_provider.provider_name,
                "ai_model": ai_provider.model_name,
            },
        )
    )
    session.commit()

    refreshed = session.scalar(
        select(Role).options(selectinload(Role.findings)).where(Role.id == role.id)
    )
    assert refreshed is not None
    return _serialize_role_detail(session, refreshed)
