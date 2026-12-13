"""Deterministic Python/Pandas/SQL analytics for Workforce Equity Intelligence."""

from collections.abc import Callable
import statistics
from typing import Any

import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models.audit_event import AuditEvent
from app.models.organization import Organization
from app.models.workforce import HiringFunnelRecord, WorkforceEmployee
from app.models.workforce_import import WorkforceImport
from app.schemas.workforce_equity import (
    HiringFunnelGroupMetric,
    LeadershipRepresentationSummary,
    LevelGroupRepresentation,
    LevelRepresentationRow,
    LikeForLikeCellGroupComparison,
    LikeForLikeCellMetric,
    PayGapAnalyticsResponse,
    PayGapGroupMetric,
    ProgressionRetentionMetric,
    RepresentationAnalyticsResponse,
    WeightedLikeForLikeGap,
    WorkforceAnalyticsRequest,
    WorkforceAvailableFilters,
    WorkforceDataCoverage,
    WorkforceExplainLLMOutput,
    WorkforceExplainResponse,
    WorkforceFilterState,
)
from app.seed.run import DEMO_ORGANIZATION_SLUG
from app.services.ai.base import AIProvider
from app.services.workforce_equity.prompts import (
    WORKFORCE_EXPLAIN_SYSTEM_PROMPT,
    build_workforce_explain_user_prompt,
)

SYNTHETIC_NOTICE = (
    "Synthetic demo data only (Northstar Technologies). Metrics do not represent "
    "real-world employees, applicants, or compensation outcomes."
)
DESCRIPTIVE_DISCLAIMER = (
    "Descriptive workforce aggregates only. Observed gaps or conversion differences "
    "highlight areas for human review and do not establish causation or unlawful discrimination."
)


def _suppression_message(count: int, min_cohort_size: int) -> str:
    return (
        f"Cohort size (n={count}) is below min_cohort_size={min_cohort_size}; "
        "aggregate metrics suppressed."
    )


def _resolve_min_cohort(payload: WorkforceAnalyticsRequest, settings: Settings) -> int:
    if payload.min_cohort_size is not None:
        return payload.min_cohort_size
    return max(1, int(settings.min_cohort_size))


def _load_org(session: Session) -> Organization | None:
    return session.scalar(
        select(Organization).where(Organization.slug == DEMO_ORGANIZATION_SLUG)
    )


def _has_active_workforce_imports(session: Session, organization_id: Any) -> bool:
    return (
        session.scalar(
            select(WorkforceImport.id)
            .where(
                WorkforceImport.organization_id == organization_id,
                WorkforceImport.is_active.is_(True),
                WorkforceImport.status == "imported",
            )
            .limit(1)
        )
        is not None
    )


def _employees_dataframe(
    session: Session,
    organization_id: Any,
) -> pd.DataFrame:
    stmt = select(WorkforceEmployee).where(
        WorkforceEmployee.organization_id == organization_id
    )
    if _has_active_workforce_imports(session, organization_id):
        stmt = stmt.where(WorkforceEmployee.is_demo.is_(False))
    rows = session.scalars(stmt).all()
    if not rows:
        return pd.DataFrame(
            columns=[
                "snapshot_period",
                "department",
                "job_family",
                "level",
                "level_rank",
                "is_leadership",
                "demographic_group",
                "demographic_reported",
                "base_salary",
                "total_compensation",
                "tenure_years",
                "promoted_in_period",
                "retained_in_period",
            ]
        )

    records = [
        {
            "snapshot_period": r.snapshot_period,
            "department": r.department,
            "job_family": r.job_family,
            "level": r.level,
            "level_rank": int(r.level_rank),
            "is_leadership": bool(r.is_leadership),
            "demographic_group": (
                r.demographic_group.strip()
                if r.demographic_reported and r.demographic_group and r.demographic_group.strip()
                else None
            ),
            "demographic_reported": bool(
                r.demographic_reported and r.demographic_group and r.demographic_group.strip()
            ),
            "base_salary": float(r.base_salary) if r.base_salary is not None else None,
            "total_compensation": (
                float(r.total_compensation) if r.total_compensation is not None else None
            ),
            "tenure_years": float(r.tenure_years),
            "promoted_in_period": bool(r.promoted_in_period),
            "retained_in_period": bool(r.retained_in_period),
        }
        for r in rows
    ]
    return pd.DataFrame(records)


def _funnel_dataframe(
    session: Session,
    organization_id: Any,
) -> pd.DataFrame:
    stmt = select(HiringFunnelRecord).where(
        HiringFunnelRecord.organization_id == organization_id
    )
    if _has_active_workforce_imports(session, organization_id):
        stmt = stmt.where(HiringFunnelRecord.is_demo.is_(False))
    rows = session.scalars(stmt).all()
    if not rows:
        return pd.DataFrame(
            columns=[
                "snapshot_period",
                "department",
                "job_family",
                "level",
                "demographic_group",
                "demographic_reported",
                "stage_applied",
                "stage_screen",
                "stage_onsite",
                "stage_offer",
                "stage_hired",
            ]
        )

    records = [
        {
            "snapshot_period": r.snapshot_period,
            "department": r.department,
            "job_family": r.job_family,
            "level": r.level,
            "demographic_group": (
                r.demographic_group.strip()
                if r.demographic_reported and r.demographic_group and r.demographic_group.strip()
                else None
            ),
            "demographic_reported": bool(
                r.demographic_reported and r.demographic_group and r.demographic_group.strip()
            ),
            "stage_applied": bool(r.stage_applied),
            "stage_screen": bool(r.stage_screen),
            "stage_onsite": bool(r.stage_onsite),
            "stage_offer": bool(r.stage_offer),
            "stage_hired": bool(r.stage_hired),
        }
        for r in rows
    ]
    return pd.DataFrame(records)


def _available_filters_from_frames(
    emp_df: pd.DataFrame,
    funnel_df: pd.DataFrame,
) -> WorkforceAvailableFilters:
    def _collect(col: str) -> list[str]:
        vals: set[str] = set()
        if not emp_df.empty and col in emp_df.columns:
            vals.update(str(v) for v in emp_df[col].dropna().tolist() if str(v).strip())
        if not funnel_df.empty and col in funnel_df.columns:
            vals.update(str(v) for v in funnel_df[col].dropna().tolist() if str(v).strip())
        return sorted(vals)

    level_order: dict[str, int] = {}
    if not emp_df.empty:
        for _, row in emp_df[["level", "level_rank"]].drop_duplicates().iterrows():
            level_order[str(row["level"])] = int(row["level_rank"])
    all_levels = _collect("level")
    sorted_levels = sorted(all_levels, key=lambda lvl: (level_order.get(lvl, 999), lvl))

    return WorkforceAvailableFilters(
        periods=_collect("snapshot_period"),
        departments=_collect("department"),
        job_families=_collect("job_family"),
        levels=sorted_levels,
        demographic_groups=_collect("demographic_group"),
    )


def _apply_filters(df: pd.DataFrame, payload: WorkforceAnalyticsRequest) -> pd.DataFrame:
    if df.empty:
        return df
    mask = pd.Series(True, index=df.index)
    if payload.period:
        mask &= df["snapshot_period"] == payload.period
    if payload.department:
        mask &= df["department"] == payload.department
    if payload.job_family:
        mask &= df["job_family"] == payload.job_family
    if payload.level:
        mask &= df["level"] == payload.level
    return df.loc[mask].copy()


def _select_reference_group(
    reported_df: pd.DataFrame,
    requested_reference: str | None,
) -> str | None:
    if requested_reference:
        return requested_reference
    if reported_df.empty:
        return None
    counts = reported_df.groupby("demographic_group").size().to_dict()
    if "Men" in counts:
        return "Men"
    return sorted(counts.items(), key=lambda kv: (-int(kv[1]), str(kv[0])))[0][0]


def _mean_median(values: list[float]) -> tuple[float | None, float | None]:
    if not values:
        return None, None
    mean_val = round(sum(values) / len(values), 2)
    median_val = round(float(statistics.median(values)), 2)
    return mean_val, median_val


def _gap_stats(
    group_val: float | None,
    ref_val: float | None,
) -> tuple[float | None, float | None, float | None]:
    if group_val is None or ref_val is None:
        return None, None, None
    gap_amount = round(group_val - ref_val, 2)
    if ref_val <= 0:
        return gap_amount, None, None
    gap_pct = round(((group_val - ref_val) / ref_val) * 100.0, 2)
    pay_ratio = round(group_val / ref_val, 4)
    return gap_amount, gap_pct, pay_ratio


def _non_null_floats(series: pd.Series) -> list[float]:
    return [float(v) for v in series.dropna().tolist()]


def _build_employee_coverage(
    df: pd.DataFrame,
    suppressed_cohort_count: int,
    extra_notes: list[str],
) -> WorkforceDataCoverage:
    total_records = int(len(df))
    if total_records == 0:
        return WorkforceDataCoverage(
            total_records=0,
            reported_count=0,
            undisclosed_count=0,
            coverage_pct=0.0,
            missing_compensation_count=0,
            suppressed_cohort_count=suppressed_cohort_count,
            data_quality_notes=["No employee records matched the active filters.", *extra_notes],
        )

    reported_count = int(df["demographic_reported"].sum())
    undisclosed_count = total_records - reported_count
    coverage_pct = round((reported_count / total_records) * 100.0, 2)
    missing_comp = int(
        (df["base_salary"].isna() | df["total_compensation"].isna()).sum()
    )

    notes = list(extra_notes)
    if undisclosed_count > 0:
        notes.append(
            f"{undisclosed_count} of {total_records} employee record(s) have undisclosed demographic attributes "
            f"({coverage_pct:.2f}% self-reported coverage)."
        )
    if missing_comp > 0:
        notes.append(
            f"{missing_comp} employee record(s) are missing base salary or total compensation and were excluded from those salary denominators."
        )
    if suppressed_cohort_count > 0:
        notes.append(
            f"{suppressed_cohort_count} cohort(s) fell below the minimum cohort threshold and had derived metrics suppressed."
        )

    return WorkforceDataCoverage(
        total_records=total_records,
        reported_count=reported_count,
        undisclosed_count=undisclosed_count,
        coverage_pct=coverage_pct,
        missing_compensation_count=missing_comp,
        suppressed_cohort_count=suppressed_cohort_count,
        data_quality_notes=notes,
    )


def compute_pay_gap_analytics(
    session: Session,
    payload: WorkforceAnalyticsRequest,
    settings: Settings,
) -> PayGapAnalyticsResponse:
    """Compute deterministic raw and like-for-like compensation metrics in Python/Pandas."""
    min_cohort = _resolve_min_cohort(payload, settings)
    org = _load_org(session)

    if org is None:
        empty_df = pd.DataFrame()
        return PayGapAnalyticsResponse(
            synthetic_notice=SYNTHETIC_NOTICE,
            descriptive_disclaimer=DESCRIPTIVE_DISCLAIMER,
            period=payload.period,
            filters=WorkforceFilterState(
                period=payload.period,
                department=payload.department,
                job_family=payload.job_family,
                level=payload.level,
            ),
            available_filters=WorkforceAvailableFilters(
                periods=[], departments=[], job_families=[], levels=[], demographic_groups=[]
            ),
            min_cohort_size=min_cohort,
            reference_group=payload.reference_group,
            data_coverage=_build_employee_coverage(empty_df, 0, []),
            raw_groups=[],
            like_for_like_cells=[],
            weighted_like_for_like_gaps=[],
        )

    emp_all = _employees_dataframe(session, org.id)
    funnel_all = _funnel_dataframe(session, org.id)
    available = _available_filters_from_frames(emp_all, funnel_all)
    filtered = _apply_filters(emp_all, payload)

    reported = (
        filtered.loc[filtered["demographic_reported"]].copy()
        if not filtered.empty
        else filtered
    )
    reference_group = _select_reference_group(reported, payload.reference_group)

    extra_notes: list[str] = []
    if reported.empty:
        return PayGapAnalyticsResponse(
            synthetic_notice=SYNTHETIC_NOTICE,
            descriptive_disclaimer=DESCRIPTIVE_DISCLAIMER,
            period=payload.period,
            filters=WorkforceFilterState(
                period=payload.period,
                department=payload.department,
                job_family=payload.job_family,
                level=payload.level,
            ),
            available_filters=available,
            min_cohort_size=min_cohort,
            reference_group=reference_group,
            data_coverage=_build_employee_coverage(filtered, 0, extra_notes),
            raw_groups=[],
            like_for_like_cells=[],
            weighted_like_for_like_gaps=[],
        )

    # First pass per demographic group: compute sample counts and unsuppressed means/medians
    group_names = sorted(str(g) for g in reported["demographic_group"].unique().tolist())
    group_stats: dict[str, dict[str, Any]] = {}
    suppressed_raw_count = 0

    for grp in group_names:
        gdf = reported.loc[reported["demographic_group"] == grp]
        headcount = int(len(gdf))
        base_vals = _non_null_floats(gdf["base_salary"])
        comp_vals = _non_null_floats(gdf["total_compensation"])
        base_n = len(base_vals)
        comp_n = len(comp_vals)

        headcount_suppressed = headcount < min_cohort
        base_suppressed = headcount_suppressed or base_n < min_cohort
        comp_suppressed = headcount_suppressed or comp_n < min_cohort
        is_suppressed = headcount_suppressed or (base_suppressed and comp_suppressed)
        if is_suppressed:
            suppressed_raw_count += 1

        mean_base, median_base = (
            (None, None) if base_suppressed else _mean_median(base_vals)
        )
        mean_comp, median_comp = (
            (None, None) if comp_suppressed else _mean_median(comp_vals)
        )
        reason = None
        if headcount_suppressed:
            reason = _suppression_message(headcount, min_cohort)
        elif base_suppressed or comp_suppressed:
            min_sample = min(base_n, comp_n)
            reason = (
                f"Non-null compensation sample (n={min_sample}) is below "
                f"min_cohort_size={min_cohort}; affected salary metrics suppressed."
            )

        group_stats[grp] = {
            "headcount": headcount,
            "base_sample_count": base_n,
            "comp_sample_count": comp_n,
            "is_suppressed": is_suppressed,
            "small_cohort_warning": headcount_suppressed or base_suppressed or comp_suppressed,
            "suppression_reason": reason,
            "mean_base": mean_base,
            "median_base": median_base,
            "mean_comp": mean_comp,
            "median_comp": median_comp,
        }

    ref_stats = group_stats.get(reference_group) if reference_group else None
    if reference_group and ref_stats is None:
        extra_notes.append(
            f"Requested reference group '{reference_group}' has no disclosed records in scope; pay gaps omitted."
        )
    elif ref_stats and ref_stats["is_suppressed"]:
        extra_notes.append(
            f"Reference group '{reference_group}' is below min_cohort_size={min_cohort}; pay gaps against reference cannot be computed."
        )

    raw_groups: list[PayGapGroupMetric] = []
    for grp in group_names:
        st = group_stats[grp]
        is_ref = grp == reference_group

        ref_mean_base = ref_stats["mean_base"] if ref_stats else None
        ref_med_base = ref_stats["median_base"] if ref_stats else None
        ref_mean_comp = ref_stats["mean_comp"] if ref_stats else None
        ref_med_comp = ref_stats["median_comp"] if ref_stats else None

        mb_amt, mb_pct, mb_rat = _gap_stats(st["mean_base"], ref_mean_base)
        medb_amt, medb_pct, medb_rat = _gap_stats(st["median_base"], ref_med_base)
        mt_amt, mt_pct, mt_rat = _gap_stats(st["mean_comp"], ref_mean_comp)
        medt_amt, medt_pct, medt_rat = _gap_stats(st["median_comp"], ref_med_comp)

        raw_groups.append(
            PayGapGroupMetric(
                demographic_group=grp,
                headcount=st["headcount"],
                base_sample_count=st["base_sample_count"],
                comp_sample_count=st["comp_sample_count"],
                is_reference=is_ref,
                is_suppressed=st["is_suppressed"],
                small_cohort_warning=st["small_cohort_warning"],
                suppression_reason=st["suppression_reason"],
                mean_base_salary=st["mean_base"],
                median_base_salary=st["median_base"],
                mean_total_compensation=st["mean_comp"],
                median_total_compensation=st["median_comp"],
                mean_base_gap_amount=mb_amt,
                mean_base_gap_pct=mb_pct,
                pay_ratio_base_mean=mb_rat,
                median_base_gap_amount=medb_amt,
                median_base_gap_pct=medb_pct,
                pay_ratio_base_median=medb_rat,
                mean_total_gap_amount=mt_amt,
                mean_total_gap_pct=mt_pct,
                pay_ratio_total_mean=mt_rat,
                median_total_gap_amount=medt_amt,
                median_total_gap_pct=medt_pct,
                pay_ratio_total_median=medt_rat,
            )
        )

    # Like-for-like (job_family, level) cells
    cell_keys = (
        filtered[["job_family", "level", "level_rank"]]
        .drop_duplicates()
        .sort_values(by=["job_family", "level_rank", "level"])
        .to_dict(orient="records")
    )

    like_for_like_cells: list[LikeForLikeCellMetric] = []
    # Accumulators for weighted like-for-like gaps per non-reference group
    weighted_acc: dict[str, dict[str, Any]] = {
        grp: {
            "eligible_cells": 0,
            "suppressed_cells": 0,
            "eligible_headcount": 0,
            "total_mean_wsum": 0.0,
            "total_med_wsum": 0.0,
            "base_mean_wsum": 0.0,
            "base_med_wsum": 0.0,
            "base_headcount": 0,
        }
        for grp in group_names
        if grp != reference_group
    }

    for key in cell_keys:
        jf = str(key["job_family"])
        lvl = str(key["level"])
        rank = int(key["level_rank"])
        cell_all = filtered.loc[(filtered["job_family"] == jf) & (filtered["level"] == lvl)]
        cell_rep = cell_all.loc[cell_all["demographic_reported"]]

        ref_cell_df = (
            cell_rep.loc[cell_rep["demographic_group"] == reference_group]
            if reference_group
            else cell_rep.iloc[0:0]
        )
        ref_cell_comp_vals = _non_null_floats(ref_cell_df["total_compensation"])
        ref_cell_base_vals = _non_null_floats(ref_cell_df["base_salary"])
        ref_comp_n = len(ref_cell_comp_vals)
        ref_base_n = len(ref_cell_base_vals)
        ref_comp_ok = ref_comp_n >= min_cohort and len(ref_cell_df) >= min_cohort
        ref_base_ok = ref_base_n >= min_cohort and len(ref_cell_df) >= min_cohort
        ref_mean_comp, ref_med_comp = (
            _mean_median(ref_cell_comp_vals) if ref_comp_ok else (None, None)
        )
        ref_mean_base, ref_med_base = (
            _mean_median(ref_cell_base_vals) if ref_base_ok else (None, None)
        )

        cell_groups: list[LikeForLikeCellGroupComparison] = []
        cell_rep_names = sorted(str(g) for g in cell_rep["demographic_group"].unique().tolist())

        for grp in cell_rep_names:
            gdf = cell_rep.loc[cell_rep["demographic_group"] == grp]
            hc = int(len(gdf))
            comp_vals = _non_null_floats(gdf["total_compensation"])
            base_vals = _non_null_floats(gdf["base_salary"])
            comp_n = len(comp_vals)
            base_n = len(base_vals)
            is_ref = grp == reference_group

            grp_comp_ok = hc >= min_cohort and comp_n >= min_cohort and (is_ref or ref_comp_ok)
            grp_base_ok = hc >= min_cohort and base_n >= min_cohort and (is_ref or ref_base_ok)
            is_suppressed = not grp_comp_ok

            reason: str | None = None
            if hc < min_cohort or comp_n < min_cohort:
                reason = _suppression_message(min(hc, comp_n), min_cohort)
            elif not is_ref and not ref_comp_ok:
                reason = (
                    f"Reference group '{reference_group}' cell sample (n={ref_comp_n}) is below "
                    f"min_cohort_size={min_cohort}; cell comparison suppressed."
                )

            m_comp, med_comp = _mean_median(comp_vals) if grp_comp_ok else (None, None)
            m_base, med_base = _mean_median(base_vals) if grp_base_ok else (None, None)

            mt_amt, mt_pct, mt_rat = _gap_stats(m_comp, ref_mean_comp)
            medt_amt, medt_pct, medt_rat = _gap_stats(med_comp, ref_med_comp)
            _, mb_pct, _ = _gap_stats(m_base, ref_mean_base)
            _, medb_pct, _ = _gap_stats(med_base, ref_med_base)

            if grp in weighted_acc:
                if not is_suppressed and mt_pct is not None and medt_pct is not None:
                    weighted_acc[grp]["eligible_cells"] += 1
                    weighted_acc[grp]["eligible_headcount"] += comp_n
                    weighted_acc[grp]["total_mean_wsum"] += mt_pct * comp_n
                    weighted_acc[grp]["total_med_wsum"] += medt_pct * comp_n
                    if mb_pct is not None and medb_pct is not None and grp_base_ok:
                        weighted_acc[grp]["base_headcount"] += base_n
                        weighted_acc[grp]["base_mean_wsum"] += mb_pct * base_n
                        weighted_acc[grp]["base_med_wsum"] += medb_pct * base_n
                else:
                    weighted_acc[grp]["suppressed_cells"] += 1

            cell_groups.append(
                LikeForLikeCellGroupComparison(
                    demographic_group=grp,
                    headcount=hc,
                    base_sample_count=base_n,
                    comp_sample_count=comp_n,
                    is_reference=is_ref,
                    is_suppressed=is_suppressed,
                    small_cohort_warning=is_suppressed,
                    suppression_reason=reason,
                    mean_total_compensation=m_comp,
                    median_total_compensation=med_comp,
                    mean_base_salary=m_base,
                    median_base_salary=med_base,
                    mean_total_gap_amount=mt_amt,
                    mean_total_gap_pct=mt_pct,
                    pay_ratio_total_mean=mt_rat,
                    median_total_gap_amount=medt_amt,
                    median_total_gap_pct=medt_pct,
                    pay_ratio_total_median=medt_rat,
                )
            )

        like_for_like_cells.append(
            LikeForLikeCellMetric(
                job_family=jf,
                level=lvl,
                level_rank=rank,
                total_headcount=int(len(cell_all)),
                reported_headcount=int(len(cell_rep)),
                reference_group=reference_group,
                reference_comp_sample_count=ref_comp_n,
                groups=cell_groups,
            )
        )

    weighted_gaps: list[WeightedLikeForLikeGap] = []
    for grp, acc in weighted_acc.items():
        elig_n = int(acc["eligible_headcount"])
        base_n = int(acc["base_headcount"])
        weighted_gaps.append(
            WeightedLikeForLikeGap(
                demographic_group=grp,
                eligible_cell_count=int(acc["eligible_cells"]),
                suppressed_cell_count=int(acc["suppressed_cells"]),
                eligible_headcount=elig_n,
                weighted_mean_total_gap_pct=(
                    round(acc["total_mean_wsum"] / elig_n, 2) if elig_n > 0 else None
                ),
                weighted_median_total_gap_pct=(
                    round(acc["total_med_wsum"] / elig_n, 2) if elig_n > 0 else None
                ),
                weighted_mean_base_gap_pct=(
                    round(acc["base_mean_wsum"] / base_n, 2) if base_n > 0 else None
                ),
                weighted_median_base_gap_pct=(
                    round(acc["base_med_wsum"] / base_n, 2) if base_n > 0 else None
                ),
            )
        )

    return PayGapAnalyticsResponse(
        synthetic_notice=SYNTHETIC_NOTICE,
        descriptive_disclaimer=DESCRIPTIVE_DISCLAIMER,
        period=payload.period,
        filters=WorkforceFilterState(
            period=payload.period,
            department=payload.department,
            job_family=payload.job_family,
            level=payload.level,
        ),
        available_filters=available,
        min_cohort_size=min_cohort,
        reference_group=reference_group,
        data_coverage=_build_employee_coverage(filtered, suppressed_raw_count, extra_notes),
        raw_groups=raw_groups,
        like_for_like_cells=like_for_like_cells,
        weighted_like_for_like_gaps=weighted_gaps,
    )


def _rate_pct(numerator: int, denominator: int, min_cohort: int, parent_suppressed: bool) -> float | None:
    if parent_suppressed or denominator < min_cohort or denominator <= 0:
        return None
    return round((numerator / denominator) * 100.0, 2)


def _build_level_group_rows(
    df: pd.DataFrame,
    group_names: list[str],
    min_cohort: int,
) -> tuple[list[LevelGroupRepresentation], int]:
    total_hc = int(len(df))
    rep_df = df.loc[df["demographic_reported"]] if not df.empty else df
    rep_hc = int(len(rep_df))
    suppressed = 0
    rows: list[LevelGroupRepresentation] = []

    for grp in group_names:
        hc = int((rep_df["demographic_group"] == grp).sum()) if not rep_df.empty else 0
        is_sup = hc < min_cohort
        if is_sup:
            suppressed += 1
        rows.append(
            LevelGroupRepresentation(
                demographic_group=grp,
                headcount=hc,
                is_suppressed=is_sup,
                small_cohort_warning=is_sup,
                suppression_reason=_suppression_message(hc, min_cohort) if is_sup else None,
                share_of_level_pct=(
                    round((hc / total_hc) * 100.0, 2) if (not is_sup and total_hc > 0) else None
                ),
                share_of_reported_pct=(
                    round((hc / rep_hc) * 100.0, 2) if (not is_sup and rep_hc > 0) else None
                ),
            )
        )
    return rows, suppressed


def compute_representation_analytics(
    session: Session,
    payload: WorkforceAnalyticsRequest,
    settings: Settings,
) -> RepresentationAnalyticsResponse:
    """Compute deterministic representation, promotion/retention, and hiring-funnel metrics."""
    min_cohort = _resolve_min_cohort(payload, settings)
    org = _load_org(session)

    if org is None:
        empty = pd.DataFrame()
        empty_cov = _build_employee_coverage(empty, 0, [])
        return RepresentationAnalyticsResponse(
            synthetic_notice=SYNTHETIC_NOTICE,
            descriptive_disclaimer=DESCRIPTIVE_DISCLAIMER,
            period=payload.period,
            filters=WorkforceFilterState(
                period=payload.period,
                department=payload.department,
                job_family=payload.job_family,
                level=payload.level,
            ),
            available_filters=WorkforceAvailableFilters(
                periods=[], departments=[], job_families=[], levels=[], demographic_groups=[]
            ),
            min_cohort_size=min_cohort,
            employee_coverage=empty_cov,
            funnel_coverage=WorkforceDataCoverage(
                total_records=0,
                reported_count=0,
                undisclosed_count=0,
                coverage_pct=0.0,
                missing_compensation_count=0,
                suppressed_cohort_count=0,
                data_quality_notes=["No hiring funnel records matched the active filters."],
            ),
            representation_by_level=[],
            leadership_summary=LeadershipRepresentationSummary(
                total_leadership_headcount=0,
                reported_leadership_headcount=0,
                undisclosed_leadership_count=0,
                leadership_share_of_workforce_pct=0.0,
                groups=[],
            ),
            progression_and_retention=[],
            hiring_funnel=[],
        )

    emp_all = _employees_dataframe(session, org.id)
    funnel_all = _funnel_dataframe(session, org.id)
    available = _available_filters_from_frames(emp_all, funnel_all)

    emp_df = _apply_filters(emp_all, payload)
    funnel_df = _apply_filters(funnel_all, payload)

    emp_rep = emp_df.loc[emp_df["demographic_reported"]] if not emp_df.empty else emp_df
    emp_groups = sorted(str(g) for g in emp_rep["demographic_group"].unique().tolist()) if not emp_rep.empty else []

    # Representation by level
    rep_by_level: list[LevelRepresentationRow] = []
    if not emp_df.empty:
        level_meta = (
            emp_df[["level", "level_rank", "is_leadership"]]
            .drop_duplicates()
            .sort_values(by=["level_rank", "level"])
            .to_dict(orient="records")
        )
        for meta in level_meta:
            lvl = str(meta["level"])
            rank = int(meta["level_rank"])
            is_lead = bool(meta["is_leadership"])
            ldf = emp_df.loc[emp_df["level"] == lvl]
            total_hc = int(len(ldf))
            rep_hc = int(ldf["demographic_reported"].sum())
            grp_rows, _ = _build_level_group_rows(ldf, emp_groups, min_cohort)
            rep_by_level.append(
                LevelRepresentationRow(
                    level=lvl,
                    level_rank=rank,
                    is_leadership=is_lead,
                    total_headcount=total_hc,
                    reported_headcount=rep_hc,
                    undisclosed_count=total_hc - rep_hc,
                    groups=grp_rows,
                )
            )

    # Leadership summary
    lead_df = emp_df.loc[emp_df["is_leadership"]] if not emp_df.empty else emp_df
    lead_total = int(len(lead_df))
    lead_rep = int(lead_df["demographic_reported"].sum()) if lead_total > 0 else 0
    lead_groups, _ = _build_level_group_rows(lead_df, emp_groups, min_cohort) if lead_total > 0 else ([], 0)
    leadership_summary = LeadershipRepresentationSummary(
        total_leadership_headcount=lead_total,
        reported_leadership_headcount=lead_rep,
        undisclosed_leadership_count=lead_total - lead_rep,
        leadership_share_of_workforce_pct=(
            round((lead_total / len(emp_df)) * 100.0, 2) if len(emp_df) > 0 else 0.0
        ),
        groups=lead_groups,
    )

    # Promotion & retention
    progression: list[ProgressionRetentionMetric] = []
    suppressed_emp_groups = 0
    for grp in emp_groups:
        gdf = emp_rep.loc[emp_rep["demographic_group"] == grp]
        hc = int(len(gdf))
        prom = int(gdf["promoted_in_period"].sum())
        ret = int(gdf["retained_in_period"].sum())
        is_sup = hc < min_cohort
        if is_sup:
            suppressed_emp_groups += 1
        progression.append(
            ProgressionRetentionMetric(
                demographic_group=grp,
                headcount=hc,
                promoted_count=prom,
                retained_count=ret,
                is_suppressed=is_sup,
                small_cohort_warning=is_sup,
                suppression_reason=_suppression_message(hc, min_cohort) if is_sup else None,
                promotion_rate_pct=round((prom / hc) * 100.0, 2) if (not is_sup and hc > 0) else None,
                retention_rate_pct=round((ret / hc) * 100.0, 2) if (not is_sup and hc > 0) else None,
            )
        )

    # Hiring funnel
    funnel_rep = funnel_df.loc[funnel_df["demographic_reported"]] if not funnel_df.empty else funnel_df
    funnel_groups = (
        sorted(str(g) for g in funnel_rep["demographic_group"].unique().tolist())
        if not funnel_rep.empty
        else []
    )
    hiring_funnel: list[HiringFunnelGroupMetric] = []
    suppressed_funnel_groups = 0
    for grp in funnel_groups:
        fdf = funnel_rep.loc[funnel_rep["demographic_group"] == grp]
        applied_n = int(fdf["stage_applied"].sum())
        screen_n = int(fdf["stage_screen"].sum())
        onsite_n = int(fdf["stage_onsite"].sum())
        offer_n = int(fdf["stage_offer"].sum())
        hired_n = int(fdf["stage_hired"].sum())

        is_sup = applied_n < min_cohort
        if is_sup:
            suppressed_funnel_groups += 1

        hiring_funnel.append(
            HiringFunnelGroupMetric(
                demographic_group=grp,
                applied_count=applied_n,
                screen_count=screen_n,
                onsite_count=onsite_n,
                offer_count=offer_n,
                hired_count=hired_n,
                is_suppressed=is_sup,
                small_cohort_warning=is_sup,
                suppression_reason=_suppression_message(applied_n, min_cohort) if is_sup else None,
                applied_to_screen_pct=_rate_pct(screen_n, applied_n, min_cohort, is_sup),
                screen_to_onsite_pct=_rate_pct(onsite_n, screen_n, min_cohort, is_sup),
                onsite_to_offer_pct=_rate_pct(offer_n, onsite_n, min_cohort, is_sup),
                offer_to_hired_pct=_rate_pct(hired_n, offer_n, min_cohort, is_sup),
                applied_to_hired_pct=_rate_pct(hired_n, applied_n, min_cohort, is_sup),
            )
        )

    funnel_total = int(len(funnel_df))
    funnel_rep_n = int(funnel_df["demographic_reported"].sum()) if funnel_total > 0 else 0
    funnel_undisc = funnel_total - funnel_rep_n
    funnel_cov_pct = round((funnel_rep_n / funnel_total) * 100.0, 2) if funnel_total > 0 else 0.0
    funnel_notes: list[str] = []
    if funnel_total == 0:
        funnel_notes.append("No hiring funnel records matched the active filters.")
    else:
        if funnel_undisc > 0:
            funnel_notes.append(
                f"{funnel_undisc} of {funnel_total} funnel record(s) have undisclosed demographic attributes ({funnel_cov_pct:.2f}% coverage)."
            )
        if suppressed_funnel_groups > 0:
            funnel_notes.append(
                f"{suppressed_funnel_groups} funnel cohort(s) fell below min_cohort_size={min_cohort} and had conversion rates suppressed."
            )

    funnel_coverage = WorkforceDataCoverage(
        total_records=funnel_total,
        reported_count=funnel_rep_n,
        undisclosed_count=funnel_undisc,
        coverage_pct=funnel_cov_pct,
        missing_compensation_count=0,
        suppressed_cohort_count=suppressed_funnel_groups,
        data_quality_notes=funnel_notes,
    )

    return RepresentationAnalyticsResponse(
        synthetic_notice=SYNTHETIC_NOTICE,
        descriptive_disclaimer=DESCRIPTIVE_DISCLAIMER,
        period=payload.period,
        filters=WorkforceFilterState(
            period=payload.period,
            department=payload.department,
            job_family=payload.job_family,
            level=payload.level,
        ),
        available_filters=available,
        min_cohort_size=min_cohort,
        employee_coverage=_build_employee_coverage(emp_df, suppressed_emp_groups, []),
        funnel_coverage=funnel_coverage,
        representation_by_level=rep_by_level,
        leadership_summary=leadership_summary,
        progression_and_retention=progression,
        hiring_funnel=hiring_funnel,
    )


def explain_workforce_analytics(
    session: Session,
    *,
    payload: WorkforceAnalyticsRequest,
    settings: Settings,
    ai_provider: AIProvider | None = None,
    ai_provider_resolver: Callable[[], AIProvider] | None = None,
) -> WorkforceExplainResponse:
    """Generate plain-language narrative strictly from pre-computed aggregate workforce metrics."""
    pay_gap = compute_pay_gap_analytics(session, payload, settings)
    representation = compute_representation_analytics(session, payload, settings)

    active_provider = ai_provider if ai_provider is not None else ai_provider_resolver()  # type: ignore[misc]
    user_prompt = build_workforce_explain_user_prompt(
        pay_gap_summary=pay_gap.model_dump(mode="json"),
        representation_summary=representation.model_dump(mode="json"),
    )
    llm_output = active_provider.generate_structured(
        WORKFORCE_EXPLAIN_SYSTEM_PROMPT,
        user_prompt,
        WorkforceExplainLLMOutput,
        temperature=0.1,
    )

    org = _load_org(session)
    if org is not None:
        session.add(
            AuditEvent(
                organization_id=org.id,
                actor="system:ai",
                entity_type="workforce_analytics",
                entity_id=payload.period or "all",
                action="explained",
                details={
                    "filters": payload.model_dump(mode="json"),
                    "min_cohort_size": pay_gap.min_cohort_size,
                    "ai_provider": active_provider.provider_name,
                    "ai_model": active_provider.model_name,
                },
            )
        )
        session.commit()

    return WorkforceExplainResponse(
        synthetic_notice=SYNTHETIC_NOTICE,
        descriptive_disclaimer=DESCRIPTIVE_DISCLAIMER,
        summary=llm_output.summary.strip(),
        key_observations=[item.strip() for item in llm_output.key_observations if item.strip()],
        data_limitations=[item.strip() for item in llm_output.data_limitations if item.strip()],
        recommended_follow_ups=[
            item.strip() for item in llm_output.recommended_follow_ups if item.strip()
        ],
        min_cohort_size=pay_gap.min_cohort_size,
        ai_provider=active_provider.provider_name,
        ai_model=active_provider.model_name,
    )
