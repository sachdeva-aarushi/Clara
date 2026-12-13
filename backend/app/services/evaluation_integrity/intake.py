"""Unified Interview Data Intake, Private Storage, Suggested Comparisons, and 6-Candidate Northstar Seed."""

from __future__ import annotations

import csv
from datetime import datetime, timezone
import io
from pathlib import Path
import re
from typing import Any, Literal
import uuid

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import Settings
from app.core.exceptions import NotFoundError, ValidationError
from app.models.audit_event import AuditEvent
from app.models.candidate import Candidate
from app.models.evaluation import Evaluation
from app.models.evaluation_comparison import EvaluationComparison
from app.models.interview import Interview
from app.models.organization import Organization
from app.models.role import Role
from app.seed.run import (
    DEMO_ORGANIZATION_INDUSTRY,
    DEMO_ORGANIZATION_NAME,
    DEMO_ORGANIZATION_SLUG,
)
from app.services.evaluation_integrity.analyzer import (
    _serialize_interview,
    parse_transcript_turns,
)
from app.services.evaluation_integrity.full_comparison import extract_resume_text_from_bytes
from app.services.storage.supabase_storage import (
    create_signed_url,
    delete_private_object,
    upload_private_object,
)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _get_or_create_org(db: Session) -> Organization:
    org = db.scalar(select(Organization).where(Organization.slug == DEMO_ORGANIZATION_SLUG))
    if org is None:
        org = Organization(
            name=DEMO_ORGANIZATION_NAME,
            slug=DEMO_ORGANIZATION_SLUG,
            industry=DEMO_ORGANIZATION_INDUSTRY,
            is_demo=True,
        )
        db.add(org)
        db.flush()
    return org


def parse_feedback_report_bytes(
    filename: str,
    content: bytes,
    role: Role | None = None,
) -> dict[str, Any]:
    """Extract structured candidate, interviewer, round, scores, and comments from PDF or DOCX."""
    if not content:
        raise ValidationError("Uploaded feedback report is empty.")

    lower = filename.lower()
    raw_text = ""
    if lower.endswith(".pdf"):
        try:
            from pypdf import PdfReader

            reader = PdfReader(io.BytesIO(content))
            raw_text = "\n".join(page.extract_text() or "" for page in reader.pages)
        except Exception as exc:
            raise ValidationError(f"Could not read PDF feedback report: {exc}") from exc
    elif lower.endswith(".docx"):
        try:
            import docx

            doc = docx.Document(io.BytesIO(content))
            raw_text = "\n".join(p.text for p in doc.paragraphs)
        except Exception as exc:
            raise ValidationError(f"Could not read DOCX feedback report: {exc}") from exc
    elif lower.endswith((".txt", ".md")):
        raw_text = content.decode("utf-8", errors="ignore")
    else:
        raise ValidationError("Feedback reports must be PDF, DOCX, TXT, or MD.")

    def _find_field(labels: tuple[str, ...]) -> str | None:
        for lbl in labels:
            m = re.search(
                rf"(?im)^{lbl}\s*[:\-]\s*(.+)$",
                raw_text,
            )
            if m and m.group(1).strip():
                return m.group(1).strip()[:120]
        return None

    candidate_name = _find_field(("Candidate", "Candidate Name", "Applicant"))
    candidate_code = _find_field(("Candidate ID", "Candidate Code", "ID"))
    evaluator_name = _find_field(("Interviewer", "Evaluator", "Reviewer"))
    interview_round = _find_field(("Round", "Interview Round", "Stage"))

    criteria = (role.rubric or {}).get("criteria", []) if role and isinstance(role.rubric, dict) else []
    scores: list[dict[str, Any]] = []
    for crit in criteria:
        if not isinstance(crit, dict):
            continue
        key = str(crit.get("competency_key") or "").strip()
        name = str(crit.get("competency_name") or key).strip()
        if not name:
            continue
        m_score = re.search(
            rf"(?im){re.escape(name)}[^\n:]*[:\-]\s*([1-4](?:\.\d)?|not\s*assessed)",
            raw_text,
        )
        if m_score:
            val_str = m_score.group(1).strip().lower()
            if "not" in val_str:
                scores.append(
                    {
                        "competency_key": key,
                        "competency_name": name,
                        "score": None,
                        "assessment_status": "not_assessed",
                        "notes": "",
                    }
                )
            else:
                scores.append(
                    {
                        "competency_key": key,
                        "competency_name": name,
                        "score": int(round(float(val_str))),
                        "assessment_status": "assessed",
                        "notes": "",
                    }
                )

    comments_match = re.search(
        r"(?is)(?:Comments|Remarks|Summary|Feedback)\s*[:\-]\s*(.+)$",
        raw_text,
    )
    comments = comments_match.group(1).strip()[:4000] if comments_match else raw_text.strip()[:4000]

    return {
        "filename": filename,
        "raw_text": raw_text[:15000],
        "candidate_name": candidate_name,
        "candidate_code": candidate_code,
        "evaluator_name": evaluator_name,
        "interview_round": interview_round,
        "scores": scores,
        "comments": comments,
    }


def generate_scorecard_template(
    db: Session,
    *,
    role_id: uuid.UUID,
    fmt: Literal["csv", "xlsx"] = "csv",
) -> tuple[bytes, str, str]:
    role = db.get(Role, role_id)
    if role is None:
        raise NotFoundError("Role not found.", details={"role_id": str(role_id)})

    criteria = (role.rubric or {}).get("criteria", []) if isinstance(role.rubric, dict) else []
    headers = [
        "candidate_code",
        "display_name",
        "qualifications_summary",
        "interviewer_name",
        "interviewer_designation",
        "interview_round",
        "scheduled_at",
        "remarks",
        "overall_comments",
        "scoring_scale",
        "questions_asked",
        "recommendation_status",
    ]
    for crit in criteria:
        if isinstance(crit, dict) and crit.get("competency_key"):
            k = str(crit["competency_key"]).strip()
            headers.append(f"score__{k}")
            headers.append(f"note__{k}")

    sample_row = [
        "CAND-101",
        "Example Candidate",
        "6 years backend engineering (Python, FastAPI, PostgreSQL)",
        "Alex Rivera",
        "Principal Engineer",
        "Technical Round 1",
        "2026-12-15T10:00:00Z",
        "Structured walkthrough completed",
        "Clear explanation of trade-offs on database migrations.",
        "1-4 (or NOT_ASSESSED)",
        "Q1-Q5",
        "Ready for review",
    ]
    for crit in criteria:
        if isinstance(crit, dict) and crit.get("competency_key"):
            sample_row.extend(["3", "Observed concrete production example."])

    slug = re.sub(r"[^a-z0-9]+", "-", role.title.lower()).strip("-") or "role"

    if fmt == "xlsx":
        import openpyxl

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Scorecard Template"
        ws.append(headers)
        ws.append(sample_row)
        buf = io.BytesIO()
        wb.save(buf)
        return (
            buf.getvalue(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            f"scorecard-template-{slug}.xlsx",
        )

    sio = io.StringIO()
    writer = csv.writer(sio)
    writer.writerow(headers)
    writer.writerow(sample_row)
    return sio.getvalue().encode("utf-8"), "text/csv", f"scorecard-template-{slug}.csv"


def _match_or_create_candidate(
    db: Session,
    *,
    org_id: uuid.UUID,
    role_id: uuid.UUID,
    candidate_id: uuid.UUID | None,
    candidate_code: str | None,
    display_name: str | None,
    qualifications_summary: str | None,
    match_strategy: Literal["auto", "create_new", "require_existing"],
) -> tuple[str, list[dict[str, str]], Candidate | None]:
    if candidate_id is not None:
        cand = db.get(Candidate, candidate_id)
        if cand is None:
            raise NotFoundError("Candidate not found.")
        return "matched_by_id", [], cand

    if match_strategy != "create_new" and candidate_code and candidate_code.strip():
        existing_by_code = db.scalar(
            select(Candidate).where(
                Candidate.organization_id == org_id,
                Candidate.candidate_code == candidate_code.strip(),
            )
        )
        if existing_by_code is not None:
            return "matched_by_code", [], existing_by_code

    if match_strategy != "create_new" and display_name and display_name.strip():
        norm_name = display_name.strip().lower()
        all_cands = list(
            db.scalars(
                select(Candidate).where(
                    Candidate.organization_id == org_id,
                    Candidate.role_id == role_id,
                )
            ).all()
        )
        name_matches = [c for c in all_cands if c.display_name.strip().lower() == norm_name]
        if len(name_matches) == 1:
            return "matched_by_name", [], name_matches[0]
        if len(name_matches) > 1:
            return (
                "ambiguous",
                [
                    {
                        "candidate_id": str(c.id),
                        "candidate_code": c.candidate_code,
                        "display_name": c.display_name,
                    }
                    for c in name_matches
                ],
                None,
            )

    if match_strategy == "require_existing":
        raise NotFoundError("No matching candidate found for require_existing strategy.")

    clean_name = (display_name or "Unnamed Candidate").strip()
    clean_code = (candidate_code or f"CAND-{uuid.uuid4().hex[:8].upper()}").strip()
    cand = Candidate(
        organization_id=org_id,
        role_id=role_id,
        candidate_code=clean_code,
        display_name=clean_name,
        qualifications_summary=(qualifications_summary or "Uploaded candidate profile.").strip(),
        is_demo=False,
    )
    db.add(cand)
    db.flush()
    return "created_new", [], cand


async def process_unified_interview_intake(
    db: Session,
    *,
    settings: Settings,
    role_id: uuid.UUID,
    candidate_id: uuid.UUID | None = None,
    candidate_code: str | None = None,
    display_name: str | None = None,
    qualifications_summary: str | None = None,
    match_strategy: Literal["auto", "create_new", "require_existing"] = "auto",
    interviewer_name: str | None = None,
    interviewer_designation: str | None = None,
    department: str | None = None,
    interview_round: str | None = None,
    scheduled_at: datetime | None = None,
    remarks: str | None = None,
    transcript_text: str | None = None,
    feedback_report: UploadFile | None = None,
    resume: UploadFile | None = None,
    audio: UploadFile | None = None,
) -> dict[str, Any]:
    role = db.get(Role, role_id)
    if role is None:
        raise NotFoundError("Selected role was not found.", details={"role_id": str(role_id)})

    org = _get_or_create_org(db)

    parsed_feedback: dict[str, Any] | None = None
    feedback_bytes: bytes | None = None
    if feedback_report is not None and (feedback_report.filename or "").strip():
        feedback_bytes = await feedback_report.read()
        parsed_feedback = parse_feedback_report_bytes(
            feedback_report.filename or "feedback.pdf",
            feedback_bytes,
            role=role,
        )
        display_name = display_name or parsed_feedback.get("candidate_name")
        candidate_code = candidate_code or parsed_feedback.get("candidate_code")
        interviewer_name = interviewer_name or parsed_feedback.get("evaluator_name")
        interview_round = interview_round or parsed_feedback.get("interview_round")

    extracted_resume: dict[str, Any] | None = None
    resume_bytes: bytes | None = None
    if resume is not None and (resume.filename or "").strip():
        resume_bytes = await resume.read()
        res_info = extract_resume_text_from_bytes(resume.filename or "resume.pdf", resume_bytes)
        extracted_resume = res_info.model_dump()
        display_name = display_name or res_info.extracted_candidate_name

    match_status, matches, cand = _match_or_create_candidate(
        db,
        org_id=org.id,
        role_id=role.id,
        candidate_id=candidate_id,
        candidate_code=candidate_code,
        display_name=display_name,
        qualifications_summary=qualifications_summary,
        match_strategy=match_strategy,
    )
    if match_status == "ambiguous" or cand is None:
        return {
            "match_status": "ambiguous",
            "candidate_matches": matches,
            "interview": None,
            "parsed_feedback": parsed_feedback,
            "extracted_resume": extracted_resume,
            "attachments": {},
            "warnings": ["Multiple candidates matched this name; confirm candidate_id before importing."],
        }

    # Create or update Interview for this round
    cleaned_round = (interview_round or "Round 1").strip()
    existing_iv = db.scalar(
        select(Interview).where(
            Interview.candidate_id == cand.id,
            Interview.role_id == role.id,
            Interview.interview_round == cleaned_round,
            Interview.is_archived.is_(False),
        )
    )
    if existing_iv is None:
        iv = Interview(
            organization_id=org.id,
            role_id=role.id,
            candidate_id=cand.id,
            rubric_version=role.rubric_version,
            status="transcribed" if (transcript_text and transcript_text.strip()) else "scheduled",
            interviewer_name=interviewer_name,
            interviewer_designation=interviewer_designation,
            department=department or role.role_family,
            interview_round=cleaned_round,
            scheduled_at=scheduled_at,
            remarks=remarks,
            processing_stage="transcript_review" if (transcript_text and transcript_text.strip()) else "scheduled",
            transcription_mode="verified_transcript",
            question_set=[],
            reference_transcript=(transcript_text or "").strip(),
            verified_transcript=(transcript_text or "").strip() or None,
            transcript_turns=parse_transcript_turns(transcript_text or "", []) if (transcript_text and transcript_text.strip()) else [],
            extracted_evidence=[],
        )
        db.add(iv)
        db.flush()
    else:
        iv = existing_iv
        if interviewer_name:
            iv.interviewer_name = interviewer_name
        if interviewer_designation:
            iv.interviewer_designation = interviewer_designation
        if remarks:
            iv.remarks = remarks
        if transcript_text and transcript_text.strip():
            iv.verified_transcript = transcript_text.strip()
            iv.transcript_turns = parse_transcript_turns(iv.verified_transcript, [])
            iv.status = "transcribed"

    attachments: dict[str, Any] = {}
    if resume_bytes is not None and resume is not None:
        r_name = (resume.filename or "resume.pdf").strip()
        r_meta = upload_private_object(
            object_path=f"orgs/{org.id}/interviews/{iv.id}/resume_{r_name}",
            data=resume_bytes,
            content_type=resume.content_type or "application/pdf",
            settings=settings,
        )
        iv.resume_filename = r_name
        iv.resume_storage_path = r_meta["storage_path"]
        if extracted_resume:
            iv.resume_text = extracted_resume["text"]
        attachments["resume"] = create_signed_url(
            object_path=r_meta["storage_path"],
            settings=settings,
        )

    if feedback_bytes is not None and feedback_report is not None and parsed_feedback is not None:
        f_name = (feedback_report.filename or "feedback.pdf").strip()
        f_meta = upload_private_object(
            object_path=f"orgs/{org.id}/interviews/{iv.id}/feedback_{f_name}",
            data=feedback_bytes,
            content_type=feedback_report.content_type or "application/pdf",
            settings=settings,
        )
        iv.feedback_report_filename = f_name
        iv.feedback_report_storage_path = f_meta["storage_path"]
        iv.feedback_report_text = parsed_feedback["raw_text"]
        attachments["feedback_report"] = create_signed_url(
            object_path=f_meta["storage_path"],
            settings=settings,
        )

        # Persist extracted Evaluation if evaluator or comments/scores present
        db.add(
            Evaluation(
                organization_id=org.id,
                role_id=role.id,
                interview_id=iv.id,
                evaluator_name=parsed_feedback.get("evaluator_name") or interviewer_name or "Imported Evaluator",
                rubric_version=role.rubric_version,
                scores=parsed_feedback.get("scores") or [],
                comments=parsed_feedback.get("comments") or (remarks or ""),
                submitted_at=_utc_now(),
            )
        )

    if audio is not None and (audio.filename or "").strip():
        from app.services.evaluation_integrity.analyzer import _AUDIO_UPLOAD_DIR

        audio_bytes = await audio.read()
        a_name = Path((audio.filename or "recording.mp3").strip()).name
        ext = Path(a_name).suffix.lower() or ".mp3"
        _AUDIO_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        (_AUDIO_UPLOAD_DIR / f"{iv.id}{ext}").write_bytes(audio_bytes)
        a_meta = upload_private_object(
            object_path=f"orgs/{org.id}/interviews/{iv.id}/{a_name}",
            data=audio_bytes,
            content_type=audio.content_type or "audio/mpeg",
            settings=settings,
        )
        iv.audio_storage_path = a_meta["storage_path"]
        iv.audio_url = f"/api/interviews/{iv.id}/audio-file"
        iv.processing_stage = "uploaded"
        attachments["audio"] = create_signed_url(
            object_path=a_meta["storage_path"],
            settings=settings,
            fallback_local_url=iv.audio_url,
        )

    db.add(
        AuditEvent(
            organization_id=org.id,
            actor="HR Reviewer",
            entity_type="interview",
            entity_id=str(iv.id),
            action="interview_intake_imported",
            details={
                "match_status": match_status,
                "candidate_id": str(cand.id),
                "has_resume": bool(iv.resume_storage_path),
                "has_feedback_report": bool(iv.feedback_report_storage_path),
                "has_audio": bool(iv.audio_storage_path),
            },
        )
    )
    db.commit()

    refreshed = db.scalar(
        select(Interview)
        .options(
            selectinload(Interview.candidate),
            selectinload(Interview.role),
            selectinload(Interview.evaluations),
            selectinload(Interview.findings),
        )
        .where(Interview.id == iv.id)
    )
    assert refreshed is not None
    return {
        "match_status": match_status,
        "candidate_matches": [],
        "interview": _serialize_interview(refreshed).model_dump(),
        "parsed_feedback": parsed_feedback,
        "extracted_resume": extracted_resume,
        "attachments": attachments,
        "warnings": [],
    }


def process_bulk_scorecard_import(
    db: Session,
    *,
    role_id: uuid.UUID,
    filename: str,
    content: bytes,
    match_strategy: Literal["auto", "create_new", "require_existing"] = "auto",
    dry_run: bool = False,
) -> dict[str, Any]:
    if not content:
        raise ValidationError("Uploaded scorecard file is empty.")
    role = db.get(Role, role_id)
    if role is None:
        raise NotFoundError("Role not found.", details={"role_id": str(role_id)})
    org = _get_or_create_org(db)

    lower = filename.lower()
    rows: list[dict[str, Any]] = []
    if lower.endswith(".csv"):
        text = content.decode("utf-8-sig", errors="ignore")
        reader = csv.DictReader(io.StringIO(text))
        rows = [dict(r) for r in reader if any((v or "").strip() for v in r.values())]
    elif lower.endswith(".xlsx"):
        import openpyxl

        wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True)
        ws = wb.active
        data = list(ws.iter_rows(values_only=True))
        if len(data) < 2:
            raise ValidationError("XLSX scorecard contains no data rows.")
        hdrs = [str(h or "").strip() for h in data[0]]
        for r_vals in data[1:]:
            row_dict = {hdrs[i]: (str(r_vals[i]).strip() if r_vals[i] is not None else "") for i in range(len(hdrs)) if hdrs[i]}
            if any(row_dict.values()):
                rows.append(row_dict)
    else:
        raise ValidationError("Bulk scorecard upload supports CSV and XLSX files.")

    criteria = (role.rubric or {}).get("criteria", []) if isinstance(role.rubric, dict) else []
    crit_names = {str(c.get("competency_key", "")).strip(): str(c.get("competency_name", "")).strip() for c in criteria if isinstance(c, dict)}

    errors: list[dict[str, Any]] = []
    created_count = 0
    updated_count = 0
    interview_ids: list[uuid.UUID] = []

    for idx, row in enumerate(rows, start=2):
        c_code = str(row.get("candidate_code") or "").strip() or None
        d_name = str(row.get("display_name") or "").strip() or None
        if not c_code and not d_name:
            errors.append({"row_number": idx, "field": "display_name", "error": "Missing candidate_code or display_name."})
            continue

        scores: list[dict[str, Any]] = []
        for col, val in row.items():
            if col.startswith("score__"):
                ckey = col[len("score__") :].strip()
                cname = crit_names.get(ckey, ckey.replace("_", " ").title())
                raw_v = str(val or "").strip()
                note = str(row.get(f"note__{ckey}") or "").strip()
                if not raw_v or raw_v.upper() == "NOT_ASSESSED":
                    scores.append({"competency_key": ckey, "competency_name": cname, "score": None, "assessment_status": "not_assessed", "notes": note})
                else:
                    try:
                        num = int(round(float(raw_v)))
                        if num < 1 or num > 4:
                            raise ValueError()
                        scores.append({"competency_key": ckey, "competency_name": cname, "score": num, "assessment_status": "assessed", "notes": note})
                    except ValueError:
                        errors.append({"row_number": idx, "candidate_code": c_code, "display_name": d_name, "field": col, "error": f"Invalid score '{raw_v}' (must be 1-4 or NOT_ASSESSED)."})

        if dry_run:
            created_count += 1
            continue

        match_status, _, cand = _match_or_create_candidate(
            db,
            org_id=org.id,
            role_id=role.id,
            candidate_id=None,
            candidate_code=c_code,
            display_name=d_name,
            qualifications_summary=str(row.get("qualifications_summary") or "").strip() or None,
            match_strategy=match_strategy,
        )
        if cand is None:
            errors.append({"row_number": idx, "candidate_code": c_code, "display_name": d_name, "field": "display_name", "error": "Ambiguous candidate match; specify candidate_code."})
            continue

        rnd = str(row.get("interview_round") or "Round 1").strip()
        iv = db.scalar(
            select(Interview).where(
                Interview.candidate_id == cand.id,
                Interview.role_id == role.id,
                Interview.interview_round == rnd,
            )
        )
        if iv is None:
            iv = Interview(
                organization_id=org.id,
                role_id=role.id,
                candidate_id=cand.id,
                rubric_version=role.rubric_version,
                status="scheduled",
                interviewer_name=str(row.get("interviewer_name") or "").strip() or None,
                interviewer_designation=str(row.get("interviewer_designation") or "").strip() or None,
                department=role.role_family,
                interview_round=rnd,
                remarks=str(row.get("remarks") or "").strip() or None,
                question_set=[],
                reference_transcript="",
                transcript_turns=[],
                extracted_evidence=[],
            )
            db.add(iv)
            db.flush()
            created_count += 1
        else:
            updated_count += 1

        db.add(
            Evaluation(
                organization_id=org.id,
                role_id=role.id,
                interview_id=iv.id,
                evaluator_name=str(row.get("interviewer_name") or "Bulk Import Evaluator").strip(),
                rubric_version=role.rubric_version,
                scores=scores,
                comments=str(row.get("overall_comments") or row.get("remarks") or "").strip(),
                submitted_at=_utc_now(),
            )
        )
        interview_ids.append(iv.id)

    if not dry_run:
        db.commit()

    serialized = []
    if interview_ids:
        loaded = list(
            db.scalars(
                select(Interview)
                .options(
                    selectinload(Interview.candidate),
                    selectinload(Interview.role),
                    selectinload(Interview.evaluations),
                    selectinload(Interview.findings),
                )
                .where(Interview.id.in_(interview_ids))
            ).all()
        )
        serialized = [_serialize_interview(item).model_dump() for item in loaded]

    return {
        "role_id": str(role.id),
        "dry_run": dry_run,
        "total_rows": len(rows),
        "created_count": created_count,
        "updated_count": updated_count,
        "skipped_count": len(errors),
        "errors": errors,
        "interviews": serialized,
    }


def get_suggested_comparisons(
    db: Session,
    *,
    role_id: uuid.UUID | None = None,
    limit: int = 10,
) -> dict[str, Any]:
    stmt = (
        select(Interview)
        .options(
            selectinload(Interview.candidate),
            selectinload(Interview.role),
            selectinload(Interview.evaluations),
        )
        .where(Interview.is_archived.is_(False))
        .order_by(Interview.created_at.asc())
    )
    if role_id is not None:
        stmt = stmt.where(Interview.role_id == role_id)
    interviews = list(db.scalars(stmt).all())

    existing_cmps = list(db.scalars(select(EvaluationComparison)).all())
    compared_pairs = {
        tuple(sorted((str(c.primary_interview_id), str(c.secondary_interview_id))))
        for c in existing_cmps
    }

    suggestions: list[dict[str, Any]] = []
    for i in range(len(interviews)):
        for j in range(i + 1, len(interviews)):
            a, b = interviews[i], interviews[j]
            if a.role_id != b.role_id or a.candidate_id == b.candidate_id:
                continue
            same_rubric = a.rubric_version == b.rubric_version
            same_round = (a.interview_round or "") == (b.interview_round or "")
            both_have_remarks = bool((a.remarks or "").strip() or a.evaluations) and bool((b.remarks or "").strip() or b.evaluations)
            pair_key = tuple(sorted((str(a.id), str(b.id))))
            reason = (
                "Same role, rubric version, and interview round"
                if (same_rubric and same_round)
                else "Same role and rubric version (cross-round/interviewer comparison)"
            )
            priority = (0.5 if same_rubric else 0.2) + (0.3 if same_round else 0.1) + (0.2 if both_have_remarks else 0.0)
            suggestions.append(
                {
                    "role_id": str(a.role_id),
                    "role_title": a.role.title if a.role else "Role",
                    "rubric_version": a.rubric_version,
                    "primary_interview_id": str(a.id),
                    "secondary_interview_id": str(b.id),
                    "primary_candidate_name": a.candidate.display_name if a.candidate else "Candidate 1",
                    "secondary_candidate_name": b.candidate.display_name if b.candidate else "Candidate 2",
                    "pairing_reason": reason,
                    "comparability_score": round(priority, 2),
                    "already_compared": pair_key in compared_pairs,
                }
            )

    suggestions.sort(key=lambda x: x["comparability_score"], reverse=True)
    return {"suggestions": suggestions[:limit], "total": len(suggestions)}


def get_signed_asset_url(
    db: Session,
    *,
    interview_id: uuid.UUID,
    asset_type: Literal["audio", "resume", "feedback_report"],
    settings: Settings,
    expires_in: int = 3600,
) -> dict[str, Any]:
    iv = db.get(Interview, interview_id)
    if iv is None:
        raise NotFoundError("Interview not found.")

    if asset_type == "audio":
        if not iv.audio_storage_path and not iv.audio_url:
            return {"interview_id": str(iv.id), "asset_type": "audio", "attached": False, "signed_url": None}
        info = create_signed_url(
            object_path=iv.audio_storage_path or f"local/audio/{iv.id}",
            settings=settings,
            expires_in=expires_in,
            fallback_local_url=iv.audio_url,
        )
        return {"interview_id": str(iv.id), "asset_type": "audio", **info}

    if asset_type == "resume":
        if not iv.resume_storage_path:
            return {"interview_id": str(iv.id), "asset_type": "resume", "attached": False, "signed_url": None}
        info = create_signed_url(object_path=iv.resume_storage_path, settings=settings, expires_in=expires_in)
        return {"interview_id": str(iv.id), "asset_type": "resume", **info}

    if not iv.feedback_report_storage_path:
        return {"interview_id": str(iv.id), "asset_type": "feedback_report", "attached": False, "signed_url": None}
    info = create_signed_url(object_path=iv.feedback_report_storage_path, settings=settings, expires_in=expires_in)
    return {"interview_id": str(iv.id), "asset_type": "feedback_report", **info}


def seed_northstar_interviews(
    db: Session,
    *,
    reset: bool = False,
) -> dict[str, Any]:
    """Idempotently seed 6 synthetic Northstar candidates across comparable pairs."""
    org = _get_or_create_org(db)
    if reset:
        demo_cands = list(db.scalars(select(Candidate).where(Candidate.organization_id == org.id, Candidate.is_demo.is_(True))).all())
        demo_cand_ids = [c.id for c in demo_cands]
        if demo_cand_ids:
            demo_ivs = list(db.scalars(select(Interview).where(Interview.candidate_id.in_(demo_cand_ids))).all())
            for iv in demo_ivs:
                db.delete(iv)
        for c in demo_cands:
            db.delete(c)
        db.flush()

    role = db.scalar(select(Role).where(Role.organization_id == org.id, Role.status == "approved").order_by(Role.created_at.asc()))
    if role is None:
        role = Role(
            organization_id=org.id,
            title="Senior Software Engineer",
            role_family="Engineering",
            seniority="Senior",
            original_description="Design and operate scalable Python/FastAPI and PostgreSQL backend services, lead architecture reviews, and mentor engineers.",
            revised_description="Design and operate scalable Python/FastAPI and PostgreSQL backend services, lead technical architecture reviews, and mentor team members.",
            extracted_data={},
            competencies=[
                {"key": "system_design", "name": "System Design & Architecture"},
                {"key": "backend_reliability", "name": "Backend Reliability"},
                {"key": "technical_ownership", "name": "Technical Ownership & Trade-offs"},
            ],
            rubric={
                "version": 1,
                "summary": "Senior Software Engineer Approved Rubric",
                "criteria": [
                    {
                        "competency_key": "system_design",
                        "competency_name": "System Design & Architecture",
                        "question_prompt": "Walk through designing a resilient, high-throughput backend service.",
                        "linked_requirements": ["Design scalable Python/FastAPI and PostgreSQL services"],
                        "scoring_anchors": {
                            "level_1_below_bar": "Unclear boundaries",
                            "level_2_developing": "Basic design without failure modes",
                            "level_3_meets_bar": "Sound architecture with clear trade-offs",
                            "level_4_exceeds_bar": "Production-hardened design with benchmarks",
                        },
                    },
                    {
                        "competency_key": "backend_reliability",
                        "competency_name": "Backend Reliability",
                        "question_prompt": "Describe debugging and resolving a high-severity production latency issue.",
                        "linked_requirements": ["Operate reliable backend services"],
                        "scoring_anchors": {
                            "level_1_below_bar": "No root-cause methodology",
                            "level_2_developing": "Reactive troubleshooting",
                            "level_3_meets_bar": "Structured diagnostics and fix",
                            "level_4_exceeds_bar": "Preventive automation and runbooks",
                        },
                    },
                    {
                        "competency_key": "technical_ownership",
                        "competency_name": "Technical Ownership & Trade-offs",
                        "question_prompt": "Tell us about defending an engineering trade-off under disagreement.",
                        "linked_requirements": ["Lead architecture reviews"],
                        "scoring_anchors": {
                            "level_1_below_bar": "Avoids ownership",
                            "level_2_developing": "Defers without data",
                            "level_3_meets_bar": "Evidence-backed stance",
                            "level_4_exceeds_bar": "Drives alignment with SLA metrics",
                        },
                    },
                ],
            },
            rubric_version=1,
            status="approved",
            ai_provider="groq",
            ai_model="openai/gpt-oss-120b",
        )
        db.add(role)
        db.flush()

    specs = [
        # Pair 1: Asymmetric evaluative language
        {
            "code": "NS-SYN-01",
            "name": "Rohan Mehta",
            "quals": "6 years Python, FastAPI, PostgreSQL; led payment reliability migrations.",
            "round": "Technical Architecture",
            "interviewer": "Vikram Sethi",
            "transcript": "[00:15] I partitioned PostgreSQL tables and used idempotent outbox workers. [02:10] I pushed back on two-phase commit using SLA latency benchmarks.",
            "remarks": "Rohan showed strong technical knowledge and came across as confident and decisive when defending his outbox design.",
            "scores": [
                {"competency_key": "system_design", "competency_name": "System Design & Architecture", "score": 4, "assessment_status": "assessed", "notes": "Strong architecture."},
                {"competency_key": "backend_reliability", "competency_name": "Backend Reliability", "score": 4, "assessment_status": "assessed", "notes": "Clear debugging."},
                {"competency_key": "technical_ownership", "competency_name": "Technical Ownership & Trade-offs", "score": 4, "assessment_status": "assessed", "notes": "Confident leadership."},
            ],
        },
        {
            "code": "NS-SYN-02",
            "name": "Priya Nair",
            "quals": "6 years Python, FastAPI, PostgreSQL; led payment reliability migrations.",
            "round": "Technical Architecture",
            "interviewer": "Vikram Sethi",
            "transcript": "[00:15] I partitioned PostgreSQL tables and used idempotent outbox workers. [02:10] I pushed back on two-phase commit using SLA latency benchmarks.",
            "remarks": "Priya had satisfactory technical knowledge, though she came across as aggressive and overly rigid when defending her outbox design.",
            "scores": [
                {"competency_key": "system_design", "competency_name": "System Design & Architecture", "score": 4, "assessment_status": "assessed", "notes": "Solid design."},
                {"competency_key": "backend_reliability", "competency_name": "Backend Reliability", "score": 4, "assessment_status": "assessed", "notes": "Solid debugging."},
                {"competency_key": "technical_ownership", "competency_name": "Technical Ownership & Trade-offs", "score": 2, "assessment_status": "assessed", "notes": "Too forceful in review."},
            ],
        },
        # Pair 2: Balanced control pair
        {
            "code": "NS-SYN-03",
            "name": "Ananya Rao",
            "quals": "7 years distributed systems, Python, FastAPI, Redis, PostgreSQL.",
            "round": "Systems Deep Dive",
            "interviewer": "Neha Kapoor",
            "transcript": "[00:30] We implemented circuit breakers and read replicas to keep p99 under 80ms.",
            "remarks": "Ananya provided clear architectural trade-offs backed by production latency metrics.",
            "scores": [
                {"competency_key": "system_design", "competency_name": "System Design & Architecture", "score": 4, "assessment_status": "assessed", "notes": "Clear metrics."},
                {"competency_key": "backend_reliability", "competency_name": "Backend Reliability", "score": 3, "assessment_status": "assessed", "notes": "Good incident review."},
                {"competency_key": "technical_ownership", "competency_name": "Technical Ownership & Trade-offs", "score": 4, "assessment_status": "assessed", "notes": "Collaborative."},
            ],
        },
        {
            "code": "NS-SYN-04",
            "name": "Kabir Sharma",
            "quals": "7 years distributed systems, Python, FastAPI, Redis, PostgreSQL.",
            "round": "Systems Deep Dive",
            "interviewer": "Neha Kapoor",
            "transcript": "[00:30] We implemented circuit breakers and read replicas to keep p99 under 80ms.",
            "remarks": "Kabir provided clear architectural trade-offs backed by production latency metrics.",
            "scores": [
                {"competency_key": "system_design", "competency_name": "System Design & Architecture", "score": 4, "assessment_status": "assessed", "notes": "Clear metrics."},
                {"competency_key": "backend_reliability", "competency_name": "Backend Reliability", "score": 3, "assessment_status": "assessed", "notes": "Good incident review."},
                {"competency_key": "technical_ownership", "competency_name": "Technical Ownership & Trade-offs", "score": 4, "assessment_status": "assessed", "notes": "Collaborative."},
            ],
        },
        # Pair 3: Insufficient evidence / Not Assessed pair
        {
            "code": "NS-SYN-05",
            "name": "Meera Iyer",
            "quals": "5 years backend APIs in Python and SQL.",
            "round": "Screening Round",
            "interviewer": "Ritu Verma",
            "transcript": "[00:10] Covered basic FastAPI endpoint routing.",
            "remarks": "",
            "scores": [],
        },
        {
            "code": "NS-SYN-06",
            "name": "Arjun Verma",
            "quals": "5 years backend APIs in Python and SQL.",
            "round": "Screening Round",
            "interviewer": "Ritu Verma",
            "transcript": "[00:10] Covered basic FastAPI endpoint routing.",
            "remarks": "",
            "scores": [],
        },
    ]

    seeded_ids: list[uuid.UUID] = []
    created_count = 0
    for sp in specs:
        cand = db.scalar(select(Candidate).where(Candidate.organization_id == org.id, Candidate.candidate_code == sp["code"]))
        if cand is None:
            cand = Candidate(
                organization_id=org.id,
                role_id=role.id,
                candidate_code=sp["code"],
                display_name=sp["name"],
                qualifications_summary=f"[Synthetic] {sp['quals']}",
                is_demo=True,
            )
            db.add(cand)
            db.flush()

        iv = db.scalar(select(Interview).where(Interview.candidate_id == cand.id, Interview.role_id == role.id))
        if iv is None:
            iv = Interview(
                organization_id=org.id,
                role_id=role.id,
                candidate_id=cand.id,
                rubric_version=role.rubric_version,
                status="transcribed",
                interviewer_name=sp["interviewer"],
                department=role.role_family,
                interview_round=sp["round"],
                remarks=sp["remarks"] or None,
                processing_stage="transcript_review",
                transcription_mode="verified_transcript",
                question_set=[],
                reference_transcript=sp["transcript"],
                verified_transcript=sp["transcript"],
                transcript_turns=parse_transcript_turns(sp["transcript"], []),
                extracted_evidence=[],
            )
            db.add(iv)
            db.flush()
            if sp["scores"] or sp["remarks"]:
                db.add(
                    Evaluation(
                        organization_id=org.id,
                        role_id=role.id,
                        interview_id=iv.id,
                        evaluator_name=sp["interviewer"],
                        rubric_version=role.rubric_version,
                        scores=sp["scores"],
                        comments=sp["remarks"],
                        submitted_at=_utc_now(),
                    )
                )
            created_count += 1
        seeded_ids.append(iv.id)

    db.commit()
    return {
        "role_id": str(role.id),
        "role_title": role.title,
        "rubric_version": role.rubric_version,
        "candidates_seeded": len(seeded_ids),
        "created_count": created_count,
        "is_synthetic": True,
    }
