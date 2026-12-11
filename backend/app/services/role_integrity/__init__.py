"""Stage 1 Role Integrity service package."""

from app.services.role_integrity.auditor import (
    approve_role,
    audit_role_description,
    extract_uploaded_txt,
    get_role_detail,
    list_findings,
    list_roles,
    review_finding,
    validate_role_metadata_and_text,
)
from app.services.role_integrity.span_verifier import (
    VerifiedFindingInput,
    VerifiedRoleAuditData,
    normalize_source_text,
    resolve_excerpt_span,
    verify_llm_output_spans,
)

__all__ = [
    "VerifiedFindingInput",
    "VerifiedRoleAuditData",
    "approve_role",
    "audit_role_description",
    "extract_uploaded_txt",
    "get_role_detail",
    "list_findings",
    "list_roles",
    "normalize_source_text",
    "resolve_excerpt_span",
    "review_finding",
    "validate_role_metadata_and_text",
    "verify_llm_output_spans",
]
