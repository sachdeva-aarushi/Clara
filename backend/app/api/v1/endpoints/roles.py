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
        def _pdf_escape(s: str) -> str:
            ascii_s = s.encode("latin-1", "replace").decode("latin-1")
            return ascii_s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

        lines_with_size: list[tuple[str, int]] = [
            (f"{role.title} ({role.seniority})", 15),
            (f"Role Family: {role.role_family} | Rubric v{role.rubric_version}", 10),
            ("", 10),
        ]
        for raw_line in text_body.splitlines():
            lines_with_size.append((raw_line[:95], 10))
        if rubric_criteria:
            lines_with_size.append(("", 10))
            lines_with_size.append(("Structured Competency Rubric", 12))
            for item in rubric_criteria:
                lines_with_size.append(
                    (f"- {item.get('competency_name', '')}: {item.get('question_prompt', '')}"[:95], 10)
                )

        pages_lines: list[list[tuple[str, int]]] = []
        current_page: list[tuple[str, int]] = []
        for entry in lines_with_size:
            current_page.append(entry)
            if len(current_page) >= 46:
                pages_lines.append(current_page)
                current_page = []
        if current_page or not pages_lines:
            pages_lines.append(current_page)

        objects: list[bytes] = []
        # 1: Catalog, 2: Pages, 3: Font
        page_obj_nums = [4 + i * 2 for i in range(len(pages_lines))]
        kids_str = " ".join(f"{n} 0 R" for n in page_obj_nums)
        objects.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
        objects.append(f"2 0 obj\n<< /Type /Pages /Kids [{kids_str}] /Count {len(page_obj_nums)} >>\nendobj\n".encode("ascii"))
        objects.append(b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n")

        for idx, plines in enumerate(pages_lines):
            p_num = 4 + idx * 2
            c_num = p_num + 1
            stream_cmds = ["BT"]
            y = 750
            for text_line, fsize in plines:
                if text_line:
                    stream_cmds.append(f"/F1 {fsize} Tf 1 0 0 1 50 {y} Tm ({_pdf_escape(text_line)}) Tj")
                y -= (fsize + 5)
            stream_cmds.append("ET")
            stream_bytes = "\n".join(stream_cmds).encode("latin-1")
            objects.append(
                f"{p_num} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {c_num} 0 R >>\nendobj\n".encode("ascii")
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
