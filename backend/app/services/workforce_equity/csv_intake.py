"""Versioned CSV intake, column mapping, validation, cross-file matching, and analysis."""

from __future__ import annotations

import csv
from datetime import datetime
from decimal import Decimal, InvalidOperation
import io
import re
from typing import Any, Literal
import uuid

from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError, ValidationError
from app.models.audit_event import AuditEvent
from app.models.organization import Organization
from app.models.workforce import WorkforceEmployee
from app.models.workforce_import import WorkforceImport

DatasetType = Literal["roster", "compensation", "progression"]

TARGET_SCHEMAS: dict[DatasetType, dict[str, Any]] = {
    "roster": {
        "required": ["employee_id", "gender", "job_level", "department"],
        "optional": [
            "job_title",
            "job_family",
            "hire_date",
            "tenure",
            "location",
            "manager_id",
            "employment_status",
        ],
    },
    "compensation": {
        "required": ["employee_id", "base_salary"],
        "optional": [
            "effective_date",
            "bonus",
            "stock_or_equity_compensation",
            "salary_band",
            "salary_grade",
            "compa_ratio",
            "currency",
        ],
    },
    "progression": {
        "required": ["employee_id", "event_date"],
        "optional": [
            "previous_job_level",
            "current_job_level",
            "previous_title",
            "current_title",
            "performance_rating",
            "time_in_role",
            "promotion_status",
            "promotion_application_outcome",
            "exit_date",
            "employment_status",
        ],
    },
}

COLUMN_ALIASES: dict[str, list[str]] = {
    "employee_id": ["employee_id", "emp_id", "employee_code", "worker_id", "staff_id", "id"],
    "gender": ["gender", "demographic_group", "sex", "gender_identity"],
    "job_level": ["job_level", "level", "grade_level", "band_level"],
    "department": ["department", "dept", "org_unit", "division"],
    "job_title": ["job_title", "title", "role_title", "position"],
    "job_family": ["job_family", "family", "function"],
    "hire_date": ["hire_date", "start_date", "joining_date"],
    "tenure": ["tenure", "tenure_years", "years_of_service"],
    "location": ["location", "office", "city", "country"],
    "manager_id": ["manager_id", "supervisor_id", "reports_to"],
    "employment_status": ["employment_status", "status", "active_status"],
    "effective_date": ["effective_date", "pay_period", "effective_date/pay_period", "period", "as_of_date"],
    "base_salary": ["base_salary", "salary", "annual_base", "base_pay"],
    "bonus": ["bonus", "annual_bonus", "variable_pay"],
    "stock_or_equity_compensation": ["stock_or_equity_compensation", "equity", "stock", "rsu", "equity_comp"],
    "salary_band": ["salary_band", "band", "pay_band"],
    "salary_grade": ["salary_grade", "grade", "pay_grade"],
    "compa_ratio": ["compa_ratio", "comparatio"],
    "currency": ["currency", "curr", "pay_currency"],
    "event_date": ["event_date", "promotion_date", "effective_date", "change_date"],
    "previous_job_level": ["previous_job_level", "prior_level", "old_level"],
    "current_job_level": ["current_job_level", "new_level", "level"],
    "previous_title": ["previous_title", "prior_title", "old_title"],
    "current_title": ["current_title", "new_title", "title"],
    "performance_rating": ["performance_rating", "rating", "perf_rating"],
    "time_in_role": ["time_in_role", "months_in_role", "years_in_role"],
    "promotion_status": ["promotion_status", "promoted", "promotion_flag"],
    "promotion_application_outcome": ["promotion_application_outcome", "application_outcome", "outcome"],
    "exit_date": ["exit_date", "departure_date", "termination_date"],
}


class ValidationReport(BaseModel):
    is_valid: bool
    missing_required_columns: list[str] = Field(default_factory=list)
    duplicate_employee_ids: list[str] = Field(default_factory=list)
    invalid_dates: list[str] = Field(default_factory=list)
    inconsistent_currencies: list[str] = Field(default_factory=list)
    missing_values_count: int = 0
    unmatched_employee_ids: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class WorkforceImportSummary(BaseModel):
    id: str
    dataset_type: DatasetType
    dataset_version: int
    file_name: str
    status: str
    is_active: bool
    record_count: int
    detected_columns: list[str]
    column_mapping: dict[str, str]
    validation_summary: ValidationReport
    preview_rows: list[dict[str, Any]] = Field(default_factory=list)
    created_at: str


class WorkforceImportListResponse(BaseModel):
    items: list[WorkforceImportSummary]
    active_by_type: dict[str, WorkforceImportSummary | None]


class WorkforceImportCommitRequest(BaseModel):
    column_mapping: dict[str, str]
    replace_active: bool = True


class WorkforceAnalyzeImportsResponse(BaseModel):
    joined_employees_count: int
    unmatched_compensation_ids: list[str] = Field(default_factory=list)
    unmatched_progression_ids: list[str] = Field(default_factory=list)
    snapshot_period: str
    active_datasets: list[str]
    message: str


def _get_default_org_id(db: Session) -> uuid.UUID:
    org = db.scalar(select(Organization).order_by(Organization.created_at.asc()))
    if org is None:
        org = Organization(name="Northstar Technologies", slug="northstar-technologies")
        db.add(org)
        db.commit()
        db.refresh(org)
    return org.id


def _auto_map_columns(dataset_type: DatasetType, detected: list[str]) -> dict[str, str]:
    target_fields = TARGET_SCHEMAS[dataset_type]["required"] + TARGET_SCHEMAS[dataset_type]["optional"]
    detected_lower = {col.strip().lower(): col for col in detected}
    mapping: dict[str, str] = {}
    for field in target_fields:
        aliases = COLUMN_ALIASES.get(field, [field])
        for alias in aliases:
            if alias.lower() in detected_lower:
                mapping[field] = detected_lower[alias.lower()]
                break
    return mapping


def _parse_sortable_date(val: Any) -> datetime:
    cleaned = str(val or "").strip()
    if not cleaned:
        return datetime.min
    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%m/%d/%Y", "%d-%m-%Y", "%Y-%m"):
        try:
            return datetime.strptime(cleaned[:10], fmt)
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(cleaned.replace("Z", "+00:00")).replace(tzinfo=None)
    except ValueError:
        return datetime.min


def _parse_date_safe(val: str) -> bool:
    cleaned = val.strip()
    if not cleaned:
        return True
    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%m/%d/%Y", "%d-%m-%Y", "%Y-%m"):
        try:
            datetime.strptime(cleaned[:10], fmt)
            return True
        except ValueError:
            continue
    try:
        datetime.fromisoformat(cleaned.replace("Z", "+00:00"))
        return True
    except ValueError:
        return False


def _validate_rows(
    db: Session,
    org_id: uuid.UUID,
    dataset_type: DatasetType,
    detected_columns: list[str],
    mapping: dict[str, str],
    raw_rows: list[dict[str, str]],
) -> tuple[ValidationReport, list[dict[str, Any]]]:
    required_fields = TARGET_SCHEMAS[dataset_type]["required"]
    missing_required = [
        req for req in required_fields if not mapping.get(req) or mapping[req] not in detected_columns
    ]

    emp_col = mapping.get("employee_id", "")
    seen_ids: set[str] = set()
    duplicate_ids: list[str] = []
    invalid_dates: list[str] = []
    currencies: set[str] = set()
    missing_values_count = 0
    normalized_rows: list[dict[str, Any]] = []

    date_fields = {"hire_date", "effective_date", "event_date", "exit_date"}

    for idx, row in enumerate(raw_rows, start=1):
        norm: dict[str, Any] = {}
        for target_field, src_col in mapping.items():
            val = (row.get(src_col) or "").strip()
            if not val and target_field in required_fields:
                missing_values_count += 1
            if target_field in date_fields and val and not _parse_date_safe(val):
                invalid_dates.append(f"Row {idx} ({target_field}): '{val}'")
            if target_field == "currency" and val:
                currencies.add(val.upper())
            norm[target_field] = val

        emp_id = str(norm.get("employee_id") or "").strip()
        if emp_id:
            if dataset_type == "roster" and emp_id in seen_ids and emp_id not in duplicate_ids:
                duplicate_ids.append(emp_id)
            seen_ids.add(emp_id)
        elif emp_col:
            missing_values_count += 1
        normalized_rows.append(norm)

    inconsistent_currencies = sorted(currencies) if len(currencies) > 1 else []

    # Cross-dataset employee_id check against active roster (if roster exists and this is comp/progression)
    unmatched_ids: list[str] = []
    if dataset_type in ("compensation", "progression"):
        active_roster = db.scalar(
            select(WorkforceImport)
            .where(
                WorkforceImport.organization_id == org_id,
                WorkforceImport.dataset_type == "roster",
                WorkforceImport.is_active.is_(True),
            )
        )
        if active_roster and active_roster.parsed_rows:
            roster_ids = {
                str(r.get("employee_id") or "").strip()
                for r in active_roster.parsed_rows
                if r.get("employee_id")
            }
            unmatched_ids = sorted(emp for emp in seen_ids if emp and emp not in roster_ids)

    warnings: list[str] = []
    if missing_required:
        warnings.append(f"Missing required columns: {', '.join(missing_required)}.")
    if duplicate_ids:
        warnings.append(f"Duplicate employee_id values detected: {', '.join(duplicate_ids[:5])}.")
    if invalid_dates:
        warnings.append(f"{len(invalid_dates)} invalid date value(s) detected.")
    if inconsistent_currencies:
        warnings.append(f"Multiple currencies detected: {', '.join(inconsistent_currencies)}.")
    if unmatched_ids:
        warnings.append(f"{len(unmatched_ids)} employee_id(s) not found in active Employee Master Roster.")

    is_valid = len(missing_required) == 0 and len(duplicate_ids) == 0 and len(raw_rows) > 0

    report = ValidationReport(
        is_valid=is_valid,
        missing_required_columns=missing_required,
        duplicate_employee_ids=duplicate_ids[:20],
        invalid_dates=invalid_dates[:20],
        inconsistent_currencies=inconsistent_currencies,
        missing_values_count=missing_values_count,
        unmatched_employee_ids=unmatched_ids[:20],
        warnings=warnings,
    )
    return report, normalized_rows


def _serialize_import(rec: WorkforceImport) -> WorkforceImportSummary:
    return WorkforceImportSummary(
        id=str(rec.id),
        dataset_type=rec.dataset_type,  # type: ignore[arg-type]
        dataset_version=rec.dataset_version,
        file_name=rec.file_name,
        status=rec.status,
        is_active=rec.is_active,
        record_count=rec.record_count,
        detected_columns=list(rec.detected_columns or []),
        column_mapping=dict(rec.column_mapping or {}),
        validation_summary=ValidationReport.model_validate(rec.validation_summary or {"is_valid": False}),
        preview_rows=list((rec.parsed_rows or [])[:5]),
        created_at=rec.created_at.isoformat(),
    )


def list_workforce_imports(db: Session) -> WorkforceImportListResponse:
    org_id = _get_default_org_id(db)
    rows = list(
        db.scalars(
            select(WorkforceImport)
            .where(
                WorkforceImport.organization_id == org_id,
                WorkforceImport.status != "archived",
            )
            .order_by(WorkforceImport.created_at.desc())
        ).all()
    )
    summaries = [_serialize_import(r) for r in rows]
    active_by_type: dict[str, WorkforceImportSummary | None] = {
        "roster": next((s for s in summaries if s.dataset_type == "roster" and s.is_active), None),
        "compensation": next((s for s in summaries if s.dataset_type == "compensation" and s.is_active), None),
        "progression": next((s for s in summaries if s.dataset_type == "progression" and s.is_active), None),
    }
    return WorkforceImportListResponse(items=summaries, active_by_type=active_by_type)


def preview_csv_import(
    db: Session,
    dataset_type: DatasetType,
    filename: str,
    content: bytes,
) -> WorkforceImportSummary:
    if not content:
        raise ValidationError("Uploaded CSV file is empty.")
    if not filename.lower().endswith(".csv"):
        raise ValidationError("Only CSV files are supported for workforce datasets.")

    text_data = content.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text_data))
    if not reader.fieldnames:
        raise ValidationError("CSV file contains no header row.")

    detected = [col.strip() for col in reader.fieldnames if col and col.strip()]
    raw_rows = [dict(r) for r in reader if any((v or "").strip() for v in r.values())]
    if not raw_rows:
        raise ValidationError("CSV file contains no data rows.")

    org_id = _get_default_org_id(db)
    mapping = _auto_map_columns(dataset_type, detected)
    report, normalized_rows = _validate_rows(db, org_id, dataset_type, detected, mapping, raw_rows)

    existing_versions = list(
        db.scalars(
            select(WorkforceImport.dataset_version).where(
                WorkforceImport.organization_id == org_id,
                WorkforceImport.dataset_type == dataset_type,
            )
        ).all()
    )
    next_version = (max(existing_versions) + 1) if existing_versions else 1

    rec = WorkforceImport(
        organization_id=org_id,
        dataset_type=dataset_type,
        dataset_version=next_version,
        file_name=filename,
        status="previewed",
        is_active=False,
        record_count=len(raw_rows),
        detected_columns=detected,
        column_mapping=mapping,
        validation_summary=report.model_dump(),
        parsed_rows=normalized_rows,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return _serialize_import(rec)


def commit_csv_import(
    db: Session,
    import_id: uuid.UUID,
    payload: WorkforceImportCommitRequest,
) -> WorkforceImportSummary:
    rec = db.get(WorkforceImport, import_id)
    if rec is None:
        raise NotFoundError("Workforce import record not found.")

    # Re-validate using updated column_mapping against stored rows
    # Rebuild raw-like rows from existing mapping if needed, or validate mapped fields
    report = ValidationReport.model_validate(rec.validation_summary or {"is_valid": False})
    required_fields = TARGET_SCHEMAS[rec.dataset_type]["required"]  # type: ignore[index]
    missing_req = [
        req for req in required_fields if not payload.column_mapping.get(req)
    ]
    if missing_req:
        raise ValidationError(
            f"Cannot import dataset: missing required mapped columns ({', '.join(missing_req)})."
        )
    if report.duplicate_employee_ids and rec.dataset_type == "roster":
        raise ValidationError(
            f"Cannot import Employee Master Roster with duplicate employee_id(s): {', '.join(report.duplicate_employee_ids[:5])}."
        )

    if payload.replace_active:
        prev_active = list(
            db.scalars(
                select(WorkforceImport).where(
                    WorkforceImport.organization_id == rec.organization_id,
                    WorkforceImport.dataset_type == rec.dataset_type,
                    WorkforceImport.is_active.is_(True),
                    WorkforceImport.id != rec.id,
                )
            ).all()
        )
        for prev in prev_active:
            prev.is_active = False

    rec.column_mapping = payload.column_mapping
    rec.status = "imported"
    rec.is_active = True

    db.add(
        AuditEvent(
            organization_id=rec.organization_id,
            actor="HR Reviewer",
            entity_type="workforce_import",
            entity_id=str(rec.id),
            action="dataset_imported",
            details={
                "dataset_type": rec.dataset_type,
                "dataset_version": rec.dataset_version,
                "file_name": rec.file_name,
                "record_count": rec.record_count,
            },
        )
    )
    db.commit()
    db.refresh(rec)
    return _serialize_import(rec)


def archive_workforce_import(db: Session, import_id: uuid.UUID) -> WorkforceImportSummary:
    rec = db.get(WorkforceImport, import_id)
    if rec is None:
        raise NotFoundError("Workforce import record not found.")
    rec.status = "archived"
    rec.is_active = False
    db.commit()
    db.refresh(rec)
    return _serialize_import(rec)


def delete_workforce_import(db: Session, import_id: uuid.UUID) -> dict[str, str]:
    rec = db.get(WorkforceImport, import_id)
    if rec is None:
        raise NotFoundError("Workforce import record not found.")
    deleted_id = str(rec.id)
    db.delete(rec)
    db.commit()
    return {"deleted_id": deleted_id}


def _to_decimal(val: Any) -> Decimal | None:
    if val is None:
        return None
    cleaned = re.sub(r"[,$\s]", "", str(val))
    if not cleaned:
        return None
    try:
        return Decimal(cleaned)
    except InvalidOperation:
        return None


def _level_rank_from_label(level: str) -> tuple[int, bool]:
    low = level.lower()
    if any(k in low for k in ("vp", "exec", "chief", "cxo", "svp")):
        return 6, True
    if any(k in low for k in ("director", "head", "l5", "m3")):
        return 5, True
    if any(k in low for k in ("manager", "lead", "principal", "staff", "l4", "m2", "m1")):
        return 4, True
    if any(k in low for k in ("senior", "sr", "l3")):
        return 3, False
    if any(k in low for k in ("mid", "l2")):
        return 2, False
    return 1, False


def analyze_workforce_imports(db: Session) -> WorkforceAnalyzeImportsResponse:
    """Join active roster + compensation + progression by employee_id into WorkforceEmployee."""
    org_id = _get_default_org_id(db)
    active_imports = list(
        db.scalars(
            select(WorkforceImport).where(
                WorkforceImport.organization_id == org_id,
                WorkforceImport.is_active.is_(True),
                WorkforceImport.status == "imported",
            )
        ).all()
    )
    by_type = {imp.dataset_type: imp for imp in active_imports}
    roster_imp = by_type.get("roster")
    if roster_imp is None or not roster_imp.parsed_rows:
        raise ValidationError(
            "An active Employee Master Roster CSV must be uploaded and imported before analysing workforce data."
        )

    comp_imp = by_type.get("compensation")
    prog_imp = by_type.get("progression")

    comp_by_emp: dict[str, dict[str, Any]] = {}
    unmatched_comp: list[str] = []
    if comp_imp:
        sorted_comp = sorted(
            enumerate(comp_imp.parsed_rows or []),
            key=lambda pair: (_parse_sortable_date(pair[1].get("effective_date")), pair[0]),
        )
        for _, row in sorted_comp:
            eid = str(row.get("employee_id") or "").strip()
            if eid:
                comp_by_emp[eid] = row

    prog_by_emp: dict[str, dict[str, Any]] = {}
    unmatched_prog: list[str] = []
    if prog_imp:
        sorted_prog = sorted(
            enumerate(prog_imp.parsed_rows or []),
            key=lambda pair: (_parse_sortable_date(pair[1].get("event_date")), pair[0]),
        )
        for _, row in sorted_prog:
            eid = str(row.get("employee_id") or "").strip()
            if eid:
                prog_by_emp[eid] = row

    roster_ids: set[str] = set()
    snapshot_period = "Uploaded-Current"

    # Remove previous non-demo uploaded records for this snapshot before inserting fresh join
    existing_uploaded = list(
        db.scalars(
            select(WorkforceEmployee).where(
                WorkforceEmployee.organization_id == org_id,
                WorkforceEmployee.snapshot_period == snapshot_period,
            )
        ).all()
    )
    for row in existing_uploaded:
        db.delete(row)
    db.flush()

    joined_count = 0
    for r_row in roster_imp.parsed_rows:
        eid = str(r_row.get("employee_id") or "").strip()
        if not eid or eid in roster_ids:
            continue
        roster_ids.add(eid)
        c_row = comp_by_emp.get(eid, {})
        p_row = prog_by_emp.get(eid, {})

        level = str(r_row.get("job_level") or p_row.get("current_job_level") or "L1").strip()
        level_rank, is_leadership = _level_rank_from_label(level)
        raw_gender = str(r_row.get("gender") or "").strip()
        gender_lc = raw_gender.lower()
        if gender_lc in {"woman", "women", "female", "f"}:
            gender = "Women"
        elif gender_lc in {"man", "men", "male", "m"}:
            gender = "Men"
        elif gender_lc in {"non-binary", "nonbinary", "nb"}:
            gender = "Non-binary"
        else:
            gender = raw_gender or None
        department = str(r_row.get("department") or "General").strip()
        job_family = str(r_row.get("job_family") or department).strip()

        base = _to_decimal(c_row.get("base_salary"))
        bonus = _to_decimal(c_row.get("bonus")) or Decimal("0")
        equity = _to_decimal(c_row.get("stock_or_equity_compensation")) or Decimal("0")
        total_comp = (base + bonus + equity) if base is not None else None
        tenure = _to_decimal(r_row.get("tenure")) or Decimal("0")

        promo_str = str(p_row.get("promotion_status") or p_row.get("promotion_application_outcome") or "").strip().lower()
        if promo_str in {"not_promoted", "not promoted", "no", "false", "0", "none", "denied", "rejected", "waitlisted", "not_applied"} or promo_str.startswith("not "):
            promoted = False
        else:
            promoted = promo_str in {"promoted", "approved", "yes", "true", "1"} or (
                any(k in promo_str for k in ("promoted", "approved")) and "not" not in promo_str
            )
        status_str = str(r_row.get("employment_status") or p_row.get("employment_status") or "active").lower()
        has_exit = bool(str(p_row.get("exit_date") or "").strip())
        retained = not (has_exit or any(k in status_str for k in ("terminated", "exited", "resigned", "inactive", "former", "departed", "separated")))

        emp = WorkforceEmployee(
            organization_id=org_id,
            snapshot_period=snapshot_period,
            employee_code=eid,
            department=department,
            job_family=job_family,
            level=level,
            level_rank=level_rank,
            is_leadership=is_leadership,
            demographic_group=gender,
            demographic_reported=gender is not None,
            base_salary=base,
            total_compensation=total_comp,
            tenure_years=tenure,
            promoted_in_period=promoted,
            retained_in_period=retained,
            is_demo=False,
        )
        db.add(emp)
        joined_count += 1

    unmatched_comp = sorted(eid for eid in comp_by_emp if eid not in roster_ids)
    unmatched_prog = sorted(eid for eid in prog_by_emp if eid not in roster_ids)

    db.add(
        AuditEvent(
            organization_id=org_id,
            actor="HR Reviewer",
            entity_type="workforce_import",
            entity_id=str(roster_imp.id),
            action="workforce_data_analyzed",
            details={
                "joined_employees_count": joined_count,
                "unmatched_compensation_ids": unmatched_comp[:20],
                "unmatched_progression_ids": unmatched_prog[:20],
            },
        )
    )
    db.commit()

    return WorkforceAnalyzeImportsResponse(
        joined_employees_count=joined_count,
        unmatched_compensation_ids=unmatched_comp,
        unmatched_progression_ids=unmatched_prog,
        snapshot_period=snapshot_period,
        active_datasets=sorted(by_type.keys()),
        message=f"Joined {joined_count} employee records across {', '.join(sorted(by_type.keys()))}.",
    )
