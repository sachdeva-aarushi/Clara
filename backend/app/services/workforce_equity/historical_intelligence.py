"""Full Workforce Equity & Historical Intelligence service (deterministic Python/Pandas)."""

from __future__ import annotations

from datetime import datetime
import statistics
from typing import Any

import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models.workforce import WorkforceEmployee
from app.models.workforce_import import WorkforceImport
from app.schemas.workforce_equity import (
    ApplicationOutcomeMetric,
    BrokenRungSummary,
    CompensationAnomalyItem,
    CompensationIntelligenceSection,
    ExpandedWorkforceFinding,
    FullDataCoverage,
    FullWorkforceIntelligenceResponse,
    HistoricalPeriodPoint,
    HistoricalTrendsSection,
    LeadershipRepresentationSection,
    LevelPromotionMetric,
    PerformancePromotionRow,
    PipelineStageMetric,
    PromotionProgressionSection,
    PromotionVelocityGroupMetric,
    VariableCompGroupMetric,
    WorkforceAnalyticsRequest,
    WorkforceDashboardKpis,
    WorkforceFilterState,
    WorkforceImportMeta,
)
from app.services.workforce_equity.analytics import (
    DESCRIPTIVE_DISCLAIMER,
    SYNTHETIC_NOTICE,
    _apply_filters,
    _employees_dataframe,
    _load_org,
    _resolve_min_cohort,
    _suppression_message,
    compute_pay_gap_analytics,
    compute_representation_analytics,
)
from app.services.workforce_equity.intelligence import compute_workforce_intelligence

PIPELINE_ORDER: list[tuple[str, str]] = [
    ("entry", "Entry Level"),
    ("senior_ic", "Senior IC"),
    ("manager", "Manager"),
    ("director", "Director"),
    ("vp", "VP"),
    ("c_suite", "C-Suite"),
]


def _classify_pipeline_stage(level: str | None, level_rank: int | None) -> str:
    lvl = (level or "").strip().lower()
    if any(k in lvl for k in ("c-suite", "c_suite", "chief", "ceo", "cfo", "cto", "coo", "vp+", "executive")):
        return "c_suite"
    if "vp" in lvl or "vice president" in lvl or (level_rank is not None and level_rank >= 6):
        return "vp"
    if "director" in lvl or "dir" in lvl or level_rank == 5:
        return "director"
    if "manager" in lvl or "mgr" in lvl or "lead" in lvl or level_rank == 4:
        return "manager"
    if "senior" in lvl or "staff" in lvl or "principal" in lvl or "sr" in lvl or level_rank == 3:
        return "senior_ic"
    return "entry"


def _to_float(val: Any) -> float | None:
    if val is None or val == "":
        return None
    try:
        num = float(str(val).replace(",", "").replace("$", "").strip())
        return num
    except ValueError:
        return None


def _normalize_period_label(raw_date: str | None) -> str | None:
    if not raw_date:
        return None
    cleaned = str(raw_date).strip()
    if not cleaned:
        return None
    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%m/%d/%Y", "%d-%m-%Y"):
        try:
            dt = datetime.strptime(cleaned[:10], fmt)
            quarter = (dt.month - 1) // 3 + 1
            return f"{dt.year}-Q{quarter}"
        except ValueError:
            continue
    if len(cleaned) >= 7 and cleaned[4] == "-" and cleaned[:4].isdigit() and cleaned[5:7].isdigit():
        m = int(cleaned[5:7])
        if 1 <= m <= 12:
            return f"{cleaned[:4]}-Q{(m - 1) // 3 + 1}"
    return cleaned[:10]


def _parse_sort_dt(raw: Any) -> datetime:
    cleaned = str(raw or "").strip()
    if not cleaned:
        return datetime.min
    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%m/%d/%Y", "%d-%m-%Y", "%Y-%m"):
        try:
            return datetime.strptime(cleaned[:10], fmt)
        except ValueError:
            continue
    return datetime.min


def _is_promoted_row(row: dict[str, Any]) -> bool:
    promo_str = str(row.get("promotion_status") or row.get("promotion_application_outcome") or "").strip().lower()
    if promo_str in {"not_promoted", "not promoted", "no", "false", "0", "none", "denied", "rejected", "waitlisted", "not_applied", "declined"} or promo_str.startswith("not "):
        return False
    return promo_str in {"promoted", "approved", "yes", "true", "1"} or (
        any(k in promo_str for k in ("promoted", "approved")) and "not" not in promo_str
    )


def _calc_raw_gap_pct(df: pd.DataFrame, min_cohort_size: int, col: str = "total_compensation") -> float | None:
    if df.empty or col not in df.columns:
        return None
    rep = df[(df["demographic_reported"] == True) & df[col].notna()]  # noqa: E712
    men = rep[rep["demographic_group"] == "Men"][col].tolist()
    women = rep[rep["demographic_group"] == "Women"][col].tolist()
    if len(men) < min_cohort_size or len(women) < min_cohort_size:
        return None
    mean_m = sum(float(x) for x in men) / len(men)
    mean_w = sum(float(x) for x in women) / len(women)
    if mean_m <= 0:
        return None
    return round(((mean_m - mean_w) / mean_m) * 100.0, 2)


def _calc_stratified_gap_pct(df: pd.DataFrame, min_cohort_size: int) -> float | None:
    if df.empty:
        return None
    rep = df[(df["demographic_reported"] == True) & df["total_compensation"].notna()]  # noqa: E712
    if rep.empty:
        return None
    group_cols = ["job_family", "level", "department"]
    if "salary_grade" in rep.columns and rep["salary_grade"].dropna().nunique() > 0:
        group_cols = ["job_family", "level", "salary_grade"]
    gaps: list[tuple[float, int]] = []
    for _, cell in rep.groupby(group_cols, dropna=True):
        men = cell[cell["demographic_group"] == "Men"]["total_compensation"].tolist()
        women = cell[cell["demographic_group"] == "Women"]["total_compensation"].tolist()
        if len(men) >= max(2, min_cohort_size // 3) and len(women) >= max(2, min_cohort_size // 3):
            mean_m = sum(float(x) for x in men) / len(men)
            mean_w = sum(float(x) for x in women) / len(women)
            if mean_m > 0:
                gaps.append((((mean_m - mean_w) / mean_m) * 100.0, len(men) + len(women)))
    if not gaps:
        return None
    total_w = sum(w for _, w in gaps)
    return round(sum(g * w for g, w in gaps) / total_w, 2) if total_w > 0 else None


def compute_full_workforce_intelligence(
    session: Session,
    payload: WorkforceAnalyticsRequest,
    settings: Settings,
) -> FullWorkforceIntelligenceResponse:
    """Compute the unified, scrollable Workforce Equity & Historical Intelligence payload."""
    min_cohort = _resolve_min_cohort(payload, settings)
    org = _load_org(session)

    # Reuse existing deterministic services for baseline pay-gap, representation, and core intelligence
    pay_res = compute_pay_gap_analytics(session, payload, settings)
    rep_res = compute_representation_analytics(session, payload, settings)
    intel_res = compute_workforce_intelligence(session, payload, settings)

    if org is None:
        return FullWorkforceIntelligenceResponse(
            is_synthetic=True,
            synthetic_notice=SYNTHETIC_NOTICE,
            descriptive_disclaimer=DESCRIPTIVE_DISCLAIMER,
            min_cohort_size=min_cohort,
            filters=WorkforceFilterState(
                period=payload.period,
                department=payload.department,
                job_family=payload.job_family,
                level=payload.level,
                location=payload.location,
            ),
            available_filters=pay_res.available_filters,
            available_locations=[],
            last_successful_import=None,
            data_coverage=FullDataCoverage(
                total_employees=0,
                filtered_employees=0,
                demographic_reported_count=0,
                demographic_coverage_pct=0.0,
                compensation_coverage_pct=0.0,
                progression_coverage_pct=0.0,
            ),
            kpis=WorkforceDashboardKpis(total_workforce=0, open_workforce_findings=0),
            compensation_intelligence=CompensationIntelligenceSection(
                methodology_note="No workforce records available.",
                overall_by_gender=[],
                like_for_like_cells=[],
                variable_compensation=[],
                compa_ratio_available=False,
                equity_comp_available=False,
                anomalies=[],
            ),
            leadership_representation=LeadershipRepresentationSection(
                pipeline_stages=[],
                by_department=[],
                by_job_family=[],
                by_level=[],
                occupational_segregation_notes=[],
            ),
            promotion_progression=PromotionProgressionSection(
                velocity_available=False,
                velocity_by_gender=[],
                broken_rung=BrokenRungSummary(
                    ic_women_count=0,
                    ic_men_count=0,
                    is_suppressed=True,
                    summary_note="No workforce progression records available.",
                ),
                performance_to_promotion=[],
                by_level=[],
                by_department=[],
                application_outcomes=[],
                retention_and_attrition=[],
                attrition_before_promotion_note="No exit or retention records available.",
            ),
            historical_trends=HistoricalTrendsSection(
                has_sufficient_history=False,
                period_count=0,
                limitation_notice="No historical records available.",
                data_sources_used=[],
                series=[],
            ),
            hiring_funnel=rep_res.hiring_funnel,
            findings=[],
            clara_executive_summary="No workforce dataset is loaded yet. Upload the three HR CSVs on Overview to generate Workforce Intelligence.",
        )

    # Load active WorkforceImport datasets to enrich employee records with rich CSV fields
    active_imports = list(
        session.scalars(
            select(WorkforceImport)
            .where(
                WorkforceImport.organization_id == org.id,
                WorkforceImport.is_active.is_(True),
                WorkforceImport.status == "imported",
            )
            .order_by(WorkforceImport.created_at.desc())
        ).all()
    )
    by_type = {imp.dataset_type: imp for imp in active_imports}
    has_uploaded = len(active_imports) > 0

    last_import_meta: WorkforceImportMeta | None = None
    if active_imports:
        latest = active_imports[0]
        last_import_meta = WorkforceImportMeta(
            file_name=latest.file_name,
            dataset_type=latest.dataset_type,
            dataset_version=latest.dataset_version,
            imported_at=latest.created_at.isoformat(),
            record_count=latest.record_count,
            active_datasets=sorted(by_type.keys()),
        )

    # Build lookup maps keyed by employee_id from active CSVs
    roster_map: dict[str, dict[str, Any]] = {}
    comp_map: dict[str, dict[str, Any]] = {}
    comp_history_rows: list[dict[str, Any]] = []
    prog_map: dict[str, dict[str, Any]] = {}
    prog_history_rows: list[dict[str, Any]] = []

    if "roster" in by_type:
        for r in by_type["roster"].parsed_rows or []:
            eid = str(r.get("employee_id") or "").strip()
            if eid:
                roster_map[eid] = r
    if "compensation" in by_type:
        sorted_comp = sorted(
            enumerate(by_type["compensation"].parsed_rows or []),
            key=lambda pair: (_parse_sort_dt(pair[1].get("effective_date")), pair[0]),
        )
        for _, r in sorted_comp:
            eid = str(r.get("employee_id") or "").strip()
            if eid:
                comp_map[eid] = r
                comp_history_rows.append(r)
    if "progression" in by_type:
        sorted_prog = sorted(
            enumerate(by_type["progression"].parsed_rows or []),
            key=lambda pair: (_parse_sort_dt(pair[1].get("event_date")), pair[0]),
        )
        for _, r in sorted_prog:
            eid = str(r.get("employee_id") or "").strip()
            if eid:
                prog_map[eid] = r
                prog_history_rows.append(r)

    # Load persisted WorkforceEmployee rows (strictly excluding demo rows when uploaded CSVs are active)
    emp_stmt = select(WorkforceEmployee).where(WorkforceEmployee.organization_id == org.id)
    if has_uploaded:
        emp_stmt = emp_stmt.where(WorkforceEmployee.is_demo.is_(False))
    emp_rows = list(session.scalars(emp_stmt).all())
    records: list[dict[str, Any]] = []
    for e in emp_rows:
        code = (e.employee_code or "").strip()
        r_row = roster_map.get(code, {})
        c_row = comp_map.get(code, {})
        p_row = prog_map.get(code, {})

        base_sal = float(e.base_salary) if e.base_salary is not None else _to_float(c_row.get("base_salary"))
        total_comp = float(e.total_compensation) if e.total_compensation is not None else None
        bonus_val = _to_float(c_row.get("bonus"))
        equity_val = _to_float(c_row.get("stock_or_equity_compensation"))
        if bonus_val is None and base_sal is not None and total_comp is not None:
            bonus_val = max(0.0, total_comp - base_sal - (equity_val or 0.0))

        emp_status_str = str(r_row.get("employment_status") or p_row.get("employment_status") or "").strip().lower()
        is_exited = bool(str(p_row.get("exit_date") or "").strip()) or emp_status_str in {
            "terminated",
            "exited",
            "resigned",
            "inactive",
            "departed",
            "separated",
            "former",
        }
        retained_flag = False if is_exited else bool(e.retained_in_period)

        records.append(
            {
                "employee_code": code,
                "snapshot_period": e.snapshot_period,
                "department": e.department,
                "job_family": e.job_family,
                "level": e.level,
                "level_rank": e.level_rank,
                "is_leadership": bool(e.is_leadership),
                "demographic_group": e.demographic_group,
                "demographic_reported": bool(e.demographic_reported),
                "base_salary": base_sal,
                "total_compensation": total_comp,
                "bonus": bonus_val,
                "equity": equity_val,
                "compa_ratio": _to_float(c_row.get("compa_ratio")),
                "salary_grade": str(c_row.get("salary_grade") or "").strip() or None,
                "salary_band": str(c_row.get("salary_band") or "").strip() or None,
                "location": str(r_row.get("location") or "").strip() or None,
                "tenure_years": float(e.tenure_years) if e.tenure_years is not None else _to_float(r_row.get("tenure")),
                "time_in_role_years": _to_float(p_row.get("time_in_role")),
                "performance_rating": str(p_row.get("performance_rating") or "").strip() or None,
                "promotion_status": str(p_row.get("promotion_status") or "").strip() or None,
                "promotion_application_outcome": str(p_row.get("promotion_application_outcome") or "").strip() or None,
                "previous_job_level": str(p_row.get("previous_job_level") or "").strip() or None,
                "current_job_level": str(p_row.get("current_job_level") or "").strip() or None,
                "exit_date": str(p_row.get("exit_date") or "").strip() or None,
                "promoted_in_period": e.promoted_in_period,
                "retained_in_period": retained_flag,
                "pipeline_stage": _classify_pipeline_stage(e.level, e.level_rank),
            }
        )

    full_df = pd.DataFrame(records) if records else pd.DataFrame()
    if not full_df.empty and "employee_code" in full_df.columns:
        with_code = full_df[full_df["employee_code"].astype(str).str.strip() != ""].drop_duplicates(
            subset=["employee_code"], keep="first"
        )
        without_code = full_df[full_df["employee_code"].astype(str).str.strip() == ""]
        full_df = pd.concat([with_code, without_code], ignore_index=True)
    available_locations = (
        sorted({str(v) for v in full_df["location"].dropna().tolist() if str(v).strip()})
        if not full_df.empty and "location" in full_df.columns
        else []
    )

    filtered_df = _apply_filters(full_df, payload) if not full_df.empty else full_df
    if not filtered_df.empty and payload.location and "location" in filtered_df.columns:
        filtered_df = filtered_df[filtered_df["location"] == payload.location]

    total_emp = int(len(full_df))
    active_df = (
        filtered_df[filtered_df["retained_in_period"] == True]  # noqa: E712
        if not filtered_df.empty and "retained_in_period" in filtered_df.columns
        else filtered_df
    )
    filt_emp = int(len(active_df))
    rep_df = active_df[active_df["demographic_reported"] == True] if not active_df.empty else active_df  # noqa: E712
    rep_count = int(len(rep_df))
    demo_cov = round((rep_count / filt_emp) * 100.0, 2) if filt_emp > 0 else 0.0
    comp_count = int(active_df["total_compensation"].notna().sum()) if not active_df.empty else 0
    comp_cov = round((comp_count / filt_emp) * 100.0, 2) if filt_emp > 0 else 0.0
    prog_count = int(len(prog_history_rows)) if prog_history_rows else (int(active_df["promoted_in_period"].notna().sum()) if not active_df.empty else 0)
    prog_cov = round((min(prog_count, filt_emp) / filt_emp) * 100.0, 2) if filt_emp > 0 else 0.0

    roster_codes = set(roster_map.keys()) if roster_map else {str(c) for c in (full_df["employee_code"].dropna().tolist() if not full_df.empty else [])}
    unmatched_comp = sorted(eid for eid in comp_map if eid not in roster_codes)
    unmatched_prog = sorted(eid for eid in prog_map if eid not in roster_codes)

    # 1. Compensation Intelligence (active employees, latest compensation record per employee)
    raw_gap = _calc_raw_gap_pct(active_df, min_cohort, col="base_salary") or _calc_raw_gap_pct(active_df, min_cohort, col="total_compensation")
    stratified_gap = _calc_stratified_gap_pct(active_df, min_cohort)

    compa_avail = bool(not filtered_df.empty and filtered_df["compa_ratio"].notna().any())
    equity_avail = bool(not filtered_df.empty and filtered_df["equity"].notna().any())

    variable_comp: list[VariableCompGroupMetric] = []
    if not rep_df.empty:
        for grp in sorted({str(v) for v in rep_df["demographic_group"].dropna().tolist()}):
            sub = rep_df[rep_df["demographic_group"] == grp]
            valid = sub[sub["base_salary"].notna() & sub["total_compensation"].notna()]
            hc = int(len(sub))
            sc = int(len(valid))
            suppressed = hc < min_cohort or sc < min_cohort
            if suppressed or sc == 0:
                variable_comp.append(
                    VariableCompGroupMetric(
                        demographic_group=grp,
                        headcount=hc,
                        sample_count=sc,
                        is_suppressed=True,
                        small_cohort_warning=hc < min_cohort,
                        suppression_reason=_suppression_message(min(hc, sc) if sc > 0 else hc, min_cohort),
                    )
                )
                continue
            mean_b = round(float(valid["base_salary"].mean()), 2)
            mean_t = round(float(valid["total_compensation"].mean()), 2)
            mean_bon = round(float(valid["bonus"].dropna().mean()), 2) if valid["bonus"].notna().any() else 0.0
            mean_eq = round(float(valid["equity"].dropna().mean()), 2) if valid["equity"].notna().any() else None
            mean_cr = round(float(valid["compa_ratio"].dropna().mean()), 3) if valid["compa_ratio"].notna().any() else None
            variable_comp.append(
                VariableCompGroupMetric(
                    demographic_group=grp,
                    headcount=hc,
                    sample_count=sc,
                    is_suppressed=False,
                    small_cohort_warning=False,
                    mean_base_salary=mean_b,
                    mean_bonus=mean_bon,
                    mean_equity=mean_eq,
                    mean_total_compensation=mean_t,
                    mean_compa_ratio=mean_cr,
                    bonus_share_pct=round((mean_bon / mean_t) * 100.0, 2) if mean_t > 0 else None,
                    equity_share_pct=round(((mean_eq or 0.0) / mean_t) * 100.0, 2) if mean_t > 0 and mean_eq is not None else None,
                )
            )

    comp_anomalies: list[CompensationAnomalyItem] = []
    for cell in pay_res.like_for_like_cells:
        if len(cell.groups) < 2:
            continue
        means = [(g.demographic_group, g.mean_total_compensation) for g in cell.groups if g.mean_total_compensation is not None and not g.is_suppressed]
        if len(means) >= 2:
            hi_g, hi_v = max(means, key=lambda x: x[1])
            lo_g, lo_v = min(means, key=lambda x: x[1])
            if hi_v > 0:
                diff_pct = round(((hi_v - lo_v) / hi_v) * 100.0, 2)
                if diff_pct >= 5.0:
                    comp_anomalies.append(
                        CompensationAnomalyItem(
                            id=f"comp-anom-{cell.job_family}-{cell.level}".lower().replace(" ", "-"),
                            affected_group=lo_g,
                            cohort_label=f"{cell.job_family} / {cell.level}",
                            observed_difference=f"{diff_pct:.1f}% lower mean total comp ({lo_g} vs {hi_g})",
                            comparison_baseline=f"{hi_g} mean ${hi_v:,.0f} vs {lo_g} mean ${lo_v:,.0f}",
                            sample_size=cell.total_headcount,
                            detection_method="Stratified like-for-like cohort mean comparison (>=5% threshold)",
                            why_investigate="Comparable job family and level cohort shows >=5% pay spread requiring compensation-band and tenure review.",
                        )
                    )

    # 2. Leadership Representation Pipeline
    pipeline_stages: list[PipelineStageMetric] = []
    prev_women_pct: float | None = None
    largest_drop_transition: str | None = None
    largest_drop_pp: float | None = None
    prev_stage_label: str | None = None

    for stage_key, stage_label in PIPELINE_ORDER:
        sub = active_df[active_df["pipeline_stage"] == stage_key] if not active_df.empty else active_df
        tot = int(len(sub))
        sub_rep = sub[sub["demographic_reported"] == True] if tot > 0 else sub  # noqa: E712
        rep_n = int(len(sub_rep))
        women_n = int((sub_rep["demographic_group"] == "Women").sum()) if rep_n > 0 else 0
        men_n = int((sub_rep["demographic_group"] == "Men").sum()) if rep_n > 0 else 0
        suppressed = rep_n < min_cohort
        w_pct = round((women_n / rep_n) * 100.0, 2) if (not suppressed and rep_n > 0) else None
        m_pct = round((men_n / rep_n) * 100.0, 2) if (not suppressed and rep_n > 0) else None
        drop_pp = round(prev_women_pct - w_pct, 2) if (prev_women_pct is not None and w_pct is not None) else None
        if drop_pp is not None and drop_pp > 0 and (largest_drop_pp is None or drop_pp > largest_drop_pp):
            largest_drop_pp = drop_pp
            largest_drop_transition = f"{prev_stage_label} -> {stage_label}"
        if w_pct is not None:
            prev_women_pct = w_pct
            prev_stage_label = stage_label

        pipeline_stages.append(
            PipelineStageMetric(
                stage_key=stage_key,
                stage_label=stage_label,
                total_headcount=tot,
                reported_headcount=rep_n,
                women_count=women_n,
                women_share_pct=w_pct,
                men_share_pct=m_pct,
                is_suppressed=suppressed,
                drop_off_pp_from_prev=drop_pp,
            )
        )

    segregation_notes: list[str] = []
    for row in intel_res.department_representation:
        for g in row.groups:
            if g.demographic_group == "Women" and not g.is_suppressed and g.share_pct is not None:
                if g.share_pct < 30.0:
                    segregation_notes.append(
                        f"Department '{row.dimension_value}' has {g.share_pct:.1f}% women's representation (n={row.reported_headcount})."
                    )
                elif g.share_pct > 65.0:
                    segregation_notes.append(
                        f"Department '{row.dimension_value}' shows high concentration of women ({g.share_pct:.1f}%, n={row.reported_headcount})."
                    )

    # 3. Promotion & Career Progression Intelligence
    # When progression CSV rows exist, compute promotion outcomes strictly from progression rows joined to roster gender
    prog_eval_df = rep_df
    if prog_history_rows and not filtered_df.empty and "employee_code" in filtered_df.columns:
        roster_by_code = filtered_df.set_index("employee_code").to_dict("index")
        prog_joined_records: list[dict[str, Any]] = []
        for pr in prog_history_rows:
            eid = str(pr.get("employee_id") or "").strip()
            r_info = roster_by_code.get(eid)
            if not r_info or not r_info.get("demographic_reported"):
                continue
            prog_joined_records.append(
                {
                    "employee_code": eid,
                    "demographic_group": r_info.get("demographic_group"),
                    "promoted_in_period": _is_promoted_row(pr),
                    "time_in_role_years": _to_float(pr.get("time_in_role")),
                    "tenure_years": r_info.get("tenure_years"),
                    "pipeline_stage": r_info.get("pipeline_stage"),
                }
            )
        if prog_joined_records:
            prog_eval_df = pd.DataFrame(prog_joined_records)

    velocity_by_gender: list[PromotionVelocityGroupMetric] = []
    women_promo_rate: float | None = None
    men_promo_rate: float | None = None
    if not prog_eval_df.empty:
        for grp in sorted({str(v) for v in prog_eval_df["demographic_group"].dropna().tolist()}):
            sub = prog_eval_df[prog_eval_df["demographic_group"] == grp]
            valid_p = sub[sub["promoted_in_period"].notna()]
            hc = int(len(valid_p))
            suppressed = hc < min_cohort
            if suppressed or hc == 0:
                velocity_by_gender.append(
                    PromotionVelocityGroupMetric(
                        demographic_group=grp,
                        headcount=hc,
                        promoted_count=0,
                        is_suppressed=True,
                        suppression_reason=_suppression_message(hc, min_cohort),
                    )
                )
                continue
            prom_n = int((valid_p["promoted_in_period"] == True).sum())  # noqa: E712
            p_rate = round((prom_n / hc) * 100.0, 2)
            if grp == "Women":
                women_promo_rate = p_rate
            elif grp == "Men":
                men_promo_rate = p_rate

            tig_vals = [float(x) for x in valid_p["time_in_role_years"].dropna().tolist()]
            if not tig_vals:
                tig_vals = [float(x) for x in valid_p["tenure_years"].dropna().tolist()]
            avg_tig = round(sum(tig_vals) / len(tig_vals), 2) if tig_vals else None
            med_tig = round(statistics.median(tig_vals), 2) if tig_vals else None
            prom_only_tig = [
                float(x)
                for x in valid_p[valid_p["promoted_in_period"] == True]["time_in_role_years"].dropna().tolist()  # noqa: E712
            ]
            avg_between = round(sum(prom_only_tig) / len(prom_only_tig), 2) if prom_only_tig else avg_tig

            velocity_by_gender.append(
                PromotionVelocityGroupMetric(
                    demographic_group=grp,
                    headcount=hc,
                    promoted_count=prom_n,
                    promotion_rate_pct=p_rate,
                    avg_time_in_grade_years=avg_tig,
                    median_time_in_grade_years=med_tig,
                    avg_time_between_promotions_years=avg_between,
                    is_suppressed=False,
                )
            )

    promo_diff_pp = (
        round(women_promo_rate - men_promo_rate, 2)
        if (women_promo_rate is not None and men_promo_rate is not None)
        else None
    )

    # Broken Rung (IC -> first-line Manager)
    ic_df = rep_df[rep_df["pipeline_stage"].isin(["entry", "senior_ic"]) & rep_df["promoted_in_period"].notna()] if not rep_df.empty else rep_df
    ic_w = ic_df[ic_df["demographic_group"] == "Women"] if not ic_df.empty else ic_df
    ic_m = ic_df[ic_df["demographic_group"] == "Men"] if not ic_df.empty else ic_df
    ic_w_n, ic_m_n = int(len(ic_w)), int(len(ic_m))
    br_suppressed = ic_w_n < min_cohort or ic_m_n < min_cohort
    if not br_suppressed and ic_w_n > 0 and ic_m_n > 0:
        br_w_rate = round((int((ic_w["promoted_in_period"] == True).sum()) / ic_w_n) * 100.0, 2)  # noqa: E712
        br_m_rate = round((int((ic_m["promoted_in_period"] == True).sum()) / ic_m_n) * 100.0, 2)  # noqa: E712
        br_gap = round(br_w_rate - br_m_rate, 2)
        br_note = (
            f"IC promotion rate: Women {br_w_rate:.1f}% (n={ic_w_n}) vs Men {br_m_rate:.1f}% (n={ic_m_n}), difference {br_gap:+.1f} pp."
        )
    else:
        br_w_rate = None
        br_m_rate = None
        br_gap = None
        br_note = _suppression_message(min(ic_w_n, ic_m_n), min_cohort)

    broken_rung = BrokenRungSummary(
        ic_to_manager_women_rate_pct=br_w_rate,
        ic_to_manager_men_rate_pct=br_m_rate,
        gap_pp=br_gap,
        ic_women_count=ic_w_n,
        ic_men_count=ic_m_n,
        is_suppressed=br_suppressed,
        summary_note=br_note,
    )

    # Performance-to-Promotion parity
    perf_rows: list[PerformancePromotionRow] = []
    if not rep_df.empty and rep_df["performance_rating"].notna().any():
        for rating, sub in rep_df[rep_df["performance_rating"].notna()].groupby("performance_rating"):
            w_sub = sub[sub["demographic_group"] == "Women"]
            m_sub = sub[sub["demographic_group"] == "Men"]
            wn, mn = int(len(w_sub)), int(len(m_sub))
            wp = int((w_sub["promoted_in_period"] == True).sum())  # noqa: E712
            mp = int((m_sub["promoted_in_period"] == True).sum())  # noqa: E712
            supp = wn < min_cohort or mn < min_cohort
            w_r = round((wp / wn) * 100.0, 2) if (not supp and wn > 0) else None
            m_r = round((mp / mn) * 100.0, 2) if (not supp and mn > 0) else None
            perf_rows.append(
                PerformancePromotionRow(
                    performance_rating=str(rating),
                    women_count=wn,
                    women_promoted=wp,
                    women_rate_pct=w_r,
                    men_count=mn,
                    men_promoted=mp,
                    men_rate_pct=m_r,
                    gap_pp=round(w_r - m_r, 2) if (w_r is not None and m_r is not None) else None,
                    is_suppressed=supp,
                )
            )

    def _dim_prom(col: str) -> list[LevelPromotionMetric]:
        out: list[LevelPromotionMetric] = []
        if rep_df.empty:
            return out
        for val, sub in rep_df.groupby(col):
            valid_p = sub[sub["promoted_in_period"].notna()]
            tot = int(len(valid_p))
            prom = int((valid_p["promoted_in_period"] == True).sum())  # noqa: E712
            w_sub = valid_p[valid_p["demographic_group"] == "Women"]
            m_sub = valid_p[valid_p["demographic_group"] == "Men"]
            supp = len(w_sub) < min_cohort or len(m_sub) < min_cohort
            w_r = round((int((w_sub["promoted_in_period"] == True).sum()) / len(w_sub)) * 100.0, 2) if not supp and len(w_sub) > 0 else None  # noqa: E712
            m_r = round((int((m_sub["promoted_in_period"] == True).sum()) / len(m_sub)) * 100.0, 2) if not supp and len(m_sub) > 0 else None  # noqa: E712
            out.append(
                LevelPromotionMetric(
                    dimension_value=str(val),
                    total_count=tot,
                    promoted_count=prom,
                    women_rate_pct=w_r,
                    men_rate_pct=m_r,
                    is_suppressed=supp,
                )
            )
        return out

    outcomes: list[ApplicationOutcomeMetric] = []
    if not rep_df.empty and rep_df["promotion_application_outcome"].notna().any():
        for out_val, sub in rep_df[rep_df["promotion_application_outcome"].notna()].groupby("promotion_application_outcome"):
            outcomes.append(
                ApplicationOutcomeMetric(
                    outcome=str(out_val),
                    women_count=int((sub["demographic_group"] == "Women").sum()),
                    men_count=int((sub["demographic_group"] == "Men").sum()),
                    total_count=int(len(sub)),
                )
            )

    exit_count = int(filtered_df["exit_date"].notna().sum()) if not filtered_df.empty and "exit_date" in filtered_df.columns else 0
    has_exit_data = exit_count > 0
    attrition_note = (
        f"{exit_count} departure record(s) found in progression history; retention rates are computed across reported cohorts."
        if has_exit_data
        else "Retention & attrition unavailable: uploaded progression data contains no departure or exit dates."
    )

    # 4. Historical Equity Trends (from genuine dated records only)
    sources_used: list[str] = []
    period_buckets: dict[str, list[dict[str, Any]]] = {}

    if not filtered_df.empty:
        # Check effective_date in compensation CSV & event_date in progression CSV
        roster_lookup = filtered_df.set_index("employee_code").to_dict("index") if "employee_code" in filtered_df.columns else {}
        if comp_history_rows:
            has_eff = any(str(r.get("effective_date") or "").strip() for r in comp_history_rows)
            if has_eff:
                sources_used.append("compensation.effective_date")
                sorted_hist = sorted(
                    enumerate(comp_history_rows),
                    key=lambda pair: (_parse_sort_dt(pair[1].get("effective_date")), pair[0]),
                )
                period_emp_map: dict[str, dict[str, dict[str, Any]]] = {}
                for _, cr in sorted_hist:
                    eid = str(cr.get("employee_id") or "").strip()
                    p_lbl = _normalize_period_label(cr.get("effective_date"))
                    base_info = roster_lookup.get(eid)
                    if p_lbl and base_info:
                        rec_copy = dict(base_info)
                        b_val = _to_float(cr.get("base_salary"))
                        bon_val = _to_float(cr.get("bonus")) or 0.0
                        eq_val = _to_float(cr.get("stock_or_equity_compensation")) or 0.0
                        if b_val is not None:
                            rec_copy["base_salary"] = b_val
                            rec_copy["total_compensation"] = b_val + bon_val + eq_val
                        period_emp_map.setdefault(p_lbl, {})[eid] = rec_copy
                for p_lbl, emp_dict in period_emp_map.items():
                    period_buckets[p_lbl] = list(emp_dict.values())

        if prog_history_rows:
            has_ev = any(str(r.get("event_date") or "").strip() for r in prog_history_rows)
            if has_ev:
                sources_used.append("progression.event_date")

        if not period_buckets:
            sources_used.append("workforce_employees.snapshot_period")
            for p_val, sub in filtered_df.groupby("snapshot_period"):
                period_buckets[str(p_val)] = sub.to_dict("records")

    series: list[HistoricalPeriodPoint] = []
    for p_lbl in sorted(period_buckets.keys()):
        p_df = pd.DataFrame(period_buckets[p_lbl])
        p_rep = p_df[p_df["demographic_reported"] == True] if not p_df.empty else p_df  # noqa: E712
        rep_n = int(len(p_rep))
        suppressed = rep_n < min_cohort
        w_rep = round((int((p_rep["demographic_group"] == "Women").sum()) / rep_n) * 100.0, 2) if (not suppressed and rep_n > 0) else None
        lead_rep = p_rep[p_rep["is_leadership"] == True] if not p_rep.empty else p_rep  # noqa: E712
        w_lead = (
            round((int((lead_rep["demographic_group"] == "Women").sum()) / len(lead_rep)) * 100.0, 2)
            if len(lead_rep) >= min_cohort
            else None
        )
        pw_df = p_rep[(p_rep["demographic_group"] == "Women") & p_rep["promoted_in_period"].notna()] if not p_rep.empty else p_rep
        pm_df = p_rep[(p_rep["demographic_group"] == "Men") & p_rep["promoted_in_period"].notna()] if not p_rep.empty else p_rep
        pr_w = round((int((pw_df["promoted_in_period"] == True).sum()) / len(pw_df)) * 100.0, 2) if len(pw_df) >= min_cohort else None  # noqa: E712
        pr_m = round((int((pm_df["promoted_in_period"] == True).sum()) / len(pm_df)) * 100.0, 2) if len(pm_df) >= min_cohort else None  # noqa: E712
        tig_list = [float(x) for x in p_df["time_in_role_years"].dropna().tolist()] if "time_in_role_years" in p_df.columns else []
        avg_tig = round(sum(tig_list) / len(tig_list), 2) if tig_list else None

        series.append(
            HistoricalPeriodPoint(
                period=p_lbl,
                total_headcount=int(len(p_df)),
                women_rep_pct=w_rep,
                women_leadership_pct=w_lead,
                raw_pay_gap_pct=_calc_raw_gap_pct(p_df, min_cohort),
                like_for_like_pay_gap_pct=_calc_stratified_gap_pct(p_df, min_cohort),
                promotion_rate_women_pct=pr_w,
                promotion_rate_men_pct=pr_m,
                avg_time_in_grade_years=avg_tig,
                is_suppressed=suppressed,
            )
        )

    has_sufficient_history = len(series) >= 2
    limitation_notice = (
        None
        if has_sufficient_history
        else (
            f"Only {len(series)} dated reporting period found ({series[0].period if series else 'none'}). "
            "A single workforce snapshot cannot establish historical trends; upload multi-period effective_date / event_date records to enable trend lines."
        )
    )

    # 5. Top KPIs & Expanded Findings
    women_overall_pct: float | None = None
    if not rep_df.empty and rep_count >= min_cohort:
        women_overall_pct = round((int((rep_df["demographic_group"] == "Women").sum()) / rep_count) * 100.0, 2)
    women_lead_grp = next(
        (g for g in rep_res.leadership_summary.groups if g.demographic_group == "Women"),
        None,
    )
    women_lead_pct = (
        women_lead_grp.share_of_reported_pct
        if women_lead_grp is not None and not women_lead_grp.is_suppressed
        else None
    )

    expanded_findings: list[ExpandedWorkforceFinding] = []
    for f in intel_res.findings:
        expanded_findings.append(
            ExpandedWorkforceFinding(
                id=f.id,
                category=f.category,
                title=f.title,
                severity=f.severity,
                affected_cohort=f.affected_cohort,
                actual_metric=f.metric_value,
                baseline="Comparable peer cohort / workforce baseline",
                sample_size=f.sample_size,
                evidence=f.evidence,
                recommended_investigation=f.recommended_investigation,
                section_anchor=f.section_tab,
            )
        )
    if br_gap is not None and br_gap <= -3.0:
        expanded_findings.append(
            ExpandedWorkforceFinding(
                id="finding-broken-rung-ic-manager",
                category="broken_rung",
                title="Potential Broken-Rung Pattern (IC Promotion Rate Gap)",
                severity="high" if br_gap <= -5.0 else "medium",
                affected_cohort="Individual Contributors (Women)",
                actual_metric=f"{br_gap:+.1f} pp difference ({br_w_rate:.1f}% vs {br_m_rate:.1f}%)",
                baseline=f"Men IC promotion rate: {br_m_rate:.1f}%",
                sample_size=ic_w_n + ic_m_n,
                evidence=[br_note],
                recommended_investigation="Audit promotion nomination criteria and manager calibration for IC-to-Manager transitions.",
                section_anchor="promotion",
            )
        )

    exec_summary = (
        f"Analyzed {filt_emp} employees ({demo_cov:.0f}% demographic coverage). "
        f"Women's representation is {f'{women_overall_pct:.1f}%' if women_overall_pct is not None else 'suppressed'} overall "
        f"and {f'{women_lead_pct:.1f}%' if women_lead_pct is not None else 'suppressed'} in leadership. "
        f"Raw pay gap is {f'{raw_gap:+.1f}%' if raw_gap is not None else 'unavailable'}; "
        f"stratified like-for-like gap is {f'{stratified_gap:+.1f}%' if stratified_gap is not None else 'unavailable'}. "
        f"{len(expanded_findings)} deterministic finding(s) flagged for human review."
    )

    avail_filters = pay_res.available_filters.model_copy(update={"locations": available_locations}) if hasattr(pay_res.available_filters, "locations") else pay_res.available_filters

    return FullWorkforceIntelligenceResponse(
        is_synthetic=not has_uploaded,
        synthetic_notice=(
            "Uploaded enterprise workforce datasets active (Northstar Technologies)."
            if has_uploaded
            else SYNTHETIC_NOTICE
        ),
        descriptive_disclaimer=DESCRIPTIVE_DISCLAIMER,
        min_cohort_size=min_cohort,
        filters=WorkforceFilterState(
            period=payload.period,
            department=payload.department,
            job_family=payload.job_family,
            level=payload.level,
            location=payload.location,
        ),
        available_filters=avail_filters,
        available_locations=available_locations,
        last_successful_import=last_import_meta,
        data_coverage=FullDataCoverage(
            total_employees=total_emp,
            filtered_employees=filt_emp,
            demographic_reported_count=rep_count,
            demographic_coverage_pct=demo_cov,
            compensation_coverage_pct=comp_cov,
            progression_coverage_pct=prog_cov,
            unmatched_compensation_ids=unmatched_comp,
            unmatched_progression_ids=unmatched_prog,
        ),
        kpis=WorkforceDashboardKpis(
            total_workforce=filt_emp,
            womens_representation_pct=women_overall_pct,
            leadership_representation_pct=women_lead_pct,
            raw_gender_pay_gap_pct=raw_gap,
            adjusted_pay_gap_pct=stratified_gap,
            promotion_rate_diff_pp=promo_diff_pp,
            open_workforce_findings=len(expanded_findings),
        ),
        compensation_intelligence=CompensationIntelligenceSection(
            methodology_note=(
                "Stratified like-for-like comparison groups employees within matching job family, level, and department/salary grade. "
                "This is a stratified descriptive comparison, not a multivariate regression adjustment."
            ),
            overall_by_gender=pay_res.raw_groups,
            raw_pay_gap_pct=raw_gap,
            stratified_like_for_like_gap_pct=stratified_gap,
            like_for_like_cells=pay_res.like_for_like_cells,
            variable_compensation=variable_comp,
            compa_ratio_available=compa_avail,
            equity_comp_available=equity_avail,
            anomalies=comp_anomalies,
        ),
        leadership_representation=LeadershipRepresentationSection(
            pipeline_stages=pipeline_stages,
            largest_drop_off_transition=largest_drop_transition,
            largest_drop_off_pp=largest_drop_pp,
            by_department=intel_res.department_representation,
            by_job_family=intel_res.job_family_representation,
            by_level=rep_res.representation_by_level,
            occupational_segregation_notes=segregation_notes,
        ),
        promotion_progression=PromotionProgressionSection(
            velocity_available=any(not v.is_suppressed and v.avg_time_in_grade_years is not None for v in velocity_by_gender),
            retention_available=has_exit_data,
            velocity_by_gender=velocity_by_gender,
            broken_rung=broken_rung,
            performance_to_promotion=perf_rows,
            by_level=_dim_prom("level"),
            by_department=_dim_prom("department"),
            application_outcomes=outcomes,
            retention_and_attrition=rep_res.progression_and_retention if has_exit_data else [],
            attrition_before_promotion_note=attrition_note,
        ),
        historical_trends=HistoricalTrendsSection(
            has_sufficient_history=has_sufficient_history,
            period_count=len(series),
            limitation_notice=limitation_notice,
            data_sources_used=sources_used,
            series=series,
        ),
        hiring_funnel=rep_res.hiring_funnel,
        findings=expanded_findings,
        clara_executive_summary=exec_summary,
    )
