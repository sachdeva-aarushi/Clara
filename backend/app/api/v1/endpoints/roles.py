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
    RoleDraftSaveRequest,
    RoleListResponse,
    RoleReviseRequest,
    RoleWorkspaceResponse,
)
from app.services.ai.base import AIProvider
from app.services.ai.factory import get_ai_provider
from app.services.role_integrity.auditor import (
    approve_role,
    audit_role_description,
    extract_uploaded_txt,
    get_role_detail,
    get_role_workspace,
    list_roles,
    regenerate_role_audit,
    revise_role_in_place,
    save_role_draft,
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
    "/workspace",
    response_model=RoleWorkspaceResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Role Integrity JD management table, KPIs, and priority review queue",
)
def role_workspace_endpoint(db: Session = Depends(get_db)) -> RoleWorkspaceResponse:
    """Return dynamic Role Integrity overview cards, management rows, and priority queue."""
    return get_role_workspace(db)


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


@router.post(
    "/{role_id}/draft",
    response_model=RoleDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Save manual draft edits to revised role description",
)
def save_role_draft_endpoint(
    role_id: uuid.UUID,
    payload: RoleDraftSaveRequest,
    db: Session = Depends(get_db),
) -> RoleDetailResponse:
    """Persist manual draft edits without approving and log AuditEvent."""
    return save_role_draft(session=db, role_id=role_id, payload=payload)


@router.post(
    "/{role_id}/regenerate",
    response_model=RoleDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Regenerate Role Integrity audit and improved JD from original description",
)
def regenerate_role_audit_endpoint(
    role_id: uuid.UUID,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    ai_provider: AIProvider = Depends(get_active_ai_provider),
) -> RoleDetailResponse:
    """Re-run Groq Stage 1 audit on original description and increment rubric version."""
    return regenerate_role_audit(
        session=db,
        ai_provider=ai_provider,
        settings=settings,
        role_id=role_id,
    )


@router.get(
    "/{role_id}/export",
    status_code=status.HTTP_200_OK,
    summary="Download improved job description and rubric as PDF or DOCX",
)
def export_role_endpoint(
    role_id: uuid.UUID,
    format: str = "pdf",
    db: Session = Depends(get_db),
):
    import io
    from fastapi.responses import Response
    from app.core.exceptions import NotFoundError, ValidationError
    from app.models.role import Role

    role = db.get(Role, role_id)
    if role is None:
        raise NotFoundError("Role not found.")

    fmt = format.lower().strip()
    title_slug = (role.title or "job-description").lower().replace(" ", "-")
    text_body = role.revised_description or role.original_description or ""
    rubric_criteria = (role.rubric or {}).get("criteria") or []

    if fmt == "docx":
        import docx

        doc = docx.Document()
        doc.add_heading(f"{role.title} ({role.seniority})", level=1)
        doc.add_paragraph(f"Role Family: {role.role_family} | Rubric Version: v{role.rubric_version}")
        doc.add_heading("Improved Job Description", level=2)
        for para in text_body.split("\n"):
            if para.strip():
                doc.add_paragraph(para.strip())
        if rubric_criteria:
            doc.add_heading("Structured Competency Rubric", level=2)
            for item in rubric_criteria:
                doc.add_paragraph(
                    f"- {item.get('competency_name', '')}: {item.get('question_prompt', '')}"
                )
        buf = io.BytesIO()
        doc.save(buf)
        return Response(
            content=buf.getvalue(),
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f'attachment; filename="{title_slug}-improved.docx"'},
        )

    if fmt == "pdf":
        import textwrap

        def _pdf_escape(s: str) -> str:
            ascii_s = s.encode("latin-1", "replace").decode("latin-1")
            return ascii_s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

        # Entries: (text, font_ref, font_size, extra_gap_after)
        entries: list[tuple[str, str, int, int]] = [
            (f"{role.title} ({role.seniority})", "F2", 16, 4),
            (f"Role Family: {role.role_family}  |  Rubric v{role.rubric_version}  |  Status: {role.status.upper()}", "F1", 10, 8),
            ("__RULE__", "F1", 1, 10),
            ("Updated Job Description", "F2", 12, 4),
        ]

        for raw_para in text_body.splitlines():
            cleaned_p = raw_para.strip()
            if not cleaned_p:
                entries.append(("", "F1", 10, 4))
                continue
            is_heading = (
                cleaned_p.endswith(":")
                or (len(cleaned_p) < 48 and cleaned_p.istitle())
                or cleaned_p.startswith("##")
            )
            cleaned_p = cleaned_p.lstrip("# ").strip()
            if is_heading:
                entries.append((cleaned_p, "F2", 11, 3))
            else:
                for wrapped in textwrap.wrap(cleaned_p, width=84) or [""]:
                    entries.append((wrapped, "F1", 10, 2))

        if rubric_criteria:
            entries.append(("", "F1", 10, 6))
            entries.append(("__RULE__", "F1", 1, 10))
            entries.append(("Structured Competency Rubric", "F2", 12, 6))
            for idx, item in enumerate(rubric_criteria, start=1):
                comp_name = str(item.get("competency_name") or "").strip()
                q_prompt = str(item.get("question_prompt") or "").strip()
                entries.append((f"{idx}. {comp_name}", "F2", 10, 2))
                if q_prompt:
                    for wrapped in textwrap.wrap(q_prompt, width=80):
                        entries.append((f"   {wrapped}", "F1", 10, 2))
                entries.append(("", "F1", 10, 3))

        pages_entries: list[list[tuple[str, str, int, int]]] = []
        cur_page: list[tuple[str, str, int, int]] = []
        y_cursor = 742
        for ent in entries:
            needed = ent[2] + 4 + ent[3]
            if y_cursor - needed < 56 and cur_page:
                pages_entries.append(cur_page)
                cur_page = []
                y_cursor = 742
            cur_page.append(ent)
            y_cursor -= needed
        if cur_page or not pages_entries:
            pages_entries.append(cur_page)

        objects: list[bytes] = []
        # 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold
        page_obj_nums = [5 + i * 2 for i in range(len(pages_entries))]
        kids_str = " ".join(f"{n} 0 R" for n in page_obj_nums)
        objects.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
        objects.append(
            f"2 0 obj\n<< /Type /Pages /Kids [{kids_str}] /Count {len(page_obj_nums)} >>\nendobj\n".encode("ascii")
        )
        objects.append(b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n")
        objects.append(b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n")

        for idx, pentries in enumerate(pages_entries):
            p_num = 5 + idx * 2
            c_num = p_num + 1
            stream_cmds: list[str] = []
            y = 742
            for text_line, font_ref, fsize, gap_after in pentries:
                if text_line == "__RULE__":
                    stream_cmds.append(f"0.85 w 50 {y} m 562 {y} l S")
                    y -= (fsize + 4 + gap_after)
                    continue
                if text_line:
                    stream_cmds.append("BT")
                    stream_cmds.append(
                        f"/{font_ref} {fsize} Tf 1 0 0 1 50 {y} Tm ({_pdf_escape(text_line)}) Tj"
                    )
                    stream_cmds.append("ET")
                y -= (fsize + 4 + gap_after)
            stream_bytes = "\n".join(stream_cmds).encode("latin-1")
            objects.append(
                f"{p_num} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
                f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {c_num} 0 R >>\nendobj\n".encode("ascii")
            )
            objects.append(
                f"{c_num} 0 obj\n<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
                + stream_bytes
                + b"\nendstream\nendobj\n"
            )

        out = bytearray(b"%PDF-1.4\n")
        offsets: list[int] = [0]
        for obj in objects:
            offsets.append(len(out))
            out.extend(obj)
        xref_offset = len(out)
        out.extend(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode("ascii"))
        for off in offsets[1:]:
            out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
        out.extend(
            f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n".encode("ascii")
        )
        return Response(
            content=bytes(out),
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{title_slug}-improved.pdf"'},
        )

    raise ValidationError("Export format must be 'pdf' or 'docx'.")


@router.post(
    "/{role_id}/revise",
    response_model=RoleDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Revise a job description in place without polluting original_description",
)
def revise_role_endpoint(
    role_id: uuid.UUID,
    payload: RoleReviseRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> RoleDetailResponse:
    override = request.app.dependency_overrides.get(get_active_ai_provider)
    provider_resolver = (
        override if override is not None else lambda: get_active_ai_provider(settings)
    )
    return revise_role_in_place(
        db,
        role_id=role_id,
        instruction=payload.instruction,
        revised_by=payload.revised_by,
        include_interview_questions=payload.include_interview_questions,
        settings=settings,
        ai_provider_resolver=provider_resolver,
    )


@router.post(
    "/{role_id}/archive",
    status_code=status.HTTP_200_OK,
    summary="Archive a job description",
)
def archive_role_endpoint(
    role_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> dict[str, str]:
    from app.core.exceptions import NotFoundError
    from app.models.role import Role

    role = db.get(Role, role_id)
    if role is None:
        raise NotFoundError("Role not found.")
    role.status = "archived"
    db.commit()
    return {"id": str(role.id), "status": role.status}


@router.delete(
    "/{role_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a job description",
)
def delete_role_endpoint(
    role_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> dict[str, str]:
    from app.core.exceptions import NotFoundError
    from app.models.role import Role

    role = db.get(Role, role_id)
    if role is None:
        raise NotFoundError("Role not found.")
    deleted_id = str(role.id)
    db.delete(role)
    db.commit()
    return {"deleted_id": deleted_id}
