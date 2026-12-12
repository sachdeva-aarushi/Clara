"""Deterministic Workforce Equity & Intelligence calculations and finding detection."""

import statistics
from typing import Literal

import pandas as pd
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.schemas.workforce_equity import (
    BaseVsBonusGroupMetric,
    DimensionGroupRepresentation,
    DimensionRepresentationRow,
    ManagementVsExecutiveRow,
    PayGapAnalyticsResponse,
    RepresentationAnalyticsResponse,
    WorkforceAnalyticsRequest,
    WorkforceIntelligenceFinding,
    WorkforceIntelligenceResponse,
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


def _compute_base_vs_bonus(
    emp_df: pd.DataFrame,
    min_cohort_size: int,
) -> list[BaseVsBonusGroupMetric]:
    if emp_df.empty:
        return []

    reported_df = emp_df[emp_df["demographic_reported"] == True]  # noqa: E712
    if reported_df.empty:
        return []

    groups = sorted(
        {str(v) for v in reported_df["demographic_group"].dropna().tolist()}
    )
    results: list[BaseVsBonusGroupMetric] = []
    for group in groups:
        sub = reported_df[reported_df["demographic_group"] == group]
        headcount = int(len(sub))
        valid = sub[
            sub["base_salary"].notna() & sub["total_compensation"].notna()
        ].copy()
        sample_count = int(len(valid))
        suppressed = headcount < min_cohort_size or sample_count < min_cohort_size
        small_warning = headcount < min_cohort_size

        if suppressed or sample_count == 0:
            reason = _suppression_message(
                min(headcount, sample_count) if sample_count > 0 else headcount,
                min_cohort_size,
            )
            results.append(
                BaseVsBonusGroupMetric(
                    demographic_group=group,
                    headcount=headcount,
                    comp_sample_count=sample_count,
                    is_suppressed=True,
                    small_cohort_warning=small_warning,
                    suppression_reason=reason,
                )
            )
            continue

        bases = [float(v) for v in valid["base_salary"].tolist()]
        totals = [float(v) for v in valid["total_compensation"].tolist()]
        bonuses = [max(0.0, t - b) for b, t in zip(bases, totals)]

        mean_base = round(sum(bases) / len(bases), 2)
        median_base = round(statistics.median(bases), 2)
        mean_bonus = round(sum(bonuses) / len(bonuses), 2)
        median_bonus = round(statistics.median(bonuses), 2)
        mean_total = round(sum(totals) / len(totals), 2)
        bonus_share = round((mean_bonus / mean_total) * 100.0, 2) if mean_total > 0 else None

        results.append(
            BaseVsBonusGroupMetric(
                demographic_group=group,
                headcount=headcount,
                comp_sample_count=sample_count,
                is_suppressed=False,
                small_cohort_warning=False,
                suppression_reason=None,
                mean_base_salary=mean_base,
                median_base_salary=median_base,
                mean_bonus=mean_bonus,
                median_bonus=median_bonus,
                mean_total_compensation=mean_total,
                bonus_share_pct=bonus_share,
            )
        )

    return results


def _compute_dimension_representation(
    emp_df: pd.DataFrame,
    column: str,
    min_cohort_size: int,
) -> list[DimensionRepresentationRow]:
    if emp_df.empty or column not in emp_df.columns:
        return []

    values = sorted({str(v) for v in emp_df[column].dropna().tolist()})
    all_groups = sorted(
        {
            str(v)
            for v in emp_df[emp_df["demographic_reported"] == True][  # noqa: E712
                "demographic_group"
            ]
            .dropna()
            .tolist()
        }
    )

    rows: list[DimensionRepresentationRow] = []
    for val in values:
        sub = emp_df[emp_df[column] == val]
        total_hc = int(len(sub))
        rep_sub = sub[sub["demographic_reported"] == True]  # noqa: E712
        rep_hc = int(len(rep_sub))
        undisclosed = total_hc - rep_hc

        group_rows: list[DimensionGroupRepresentation] = []
        for group in all_groups:
            g_count = int(len(rep_sub[rep_sub["demographic_group"] == group]))
            if g_count == 0:
                continue
            suppressed = g_count < min_cohort_size
            group_rows.append(
                DimensionGroupRepresentation(
                    demographic_group=group,
                    headcount=0 if suppressed else g_count,
                    is_suppressed=suppressed,
                    small_cohort_warning=suppressed,
                    suppression_reason=(
                        _suppression_message(g_count, min_cohort_size)
                        if suppressed
                        else None
                    ),
                    share_pct=(
                        round((g_count / rep_hc) * 100.0, 2)
                        if (not suppressed and rep_hc > 0)
                        else None
                    ),
                )
            )

        rows.append(
            DimensionRepresentationRow(
                dimension_value=val,
                total_headcount=total_hc,
                reported_headcount=rep_hc,
                undisclosed_count=undisclosed,
                groups=group_rows,
            )
        )

    return rows


def _compute_management_vs_executive(
    emp_df: pd.DataFrame,
    min_cohort_size: int,
) -> list[ManagementVsExecutiveRow]:
    if emp_df.empty:
        return []

    all_groups = sorted(
        {
            str(v)
            for v in emp_df[emp_df["demographic_reported"] == True][  # noqa: E712
                "demographic_group"
            ]
            .dropna()
            .tolist()
        }
    )

    tiers: list[
        tuple[
            Literal["individual_contributor", "management", "executive"],
            str,
            pd.DataFrame,
        ]
    ] = [
        (
            "individual_contributor",
            "Individual Contributors (L3–L5)",
            emp_df[emp_df["level_rank"] <= 5],
        ),
        (
            "management",
            "Management (L6)",
            emp_df[emp_df["level_rank"] == 6],
        ),
        (
            "executive",
            "Executive Leadership (L7+)",
            emp_df[emp_df["level_rank"] >= 7],
        ),
    ]

    results: list[ManagementVsExecutiveRow] = []
    for tier_key, tier_label, sub in tiers:
        total_hc = int(len(sub))
        if total_hc == 0:
            continue
        rep_sub = sub[sub["demographic_reported"] == True]  # noqa: E712
        rep_hc = int(len(rep_sub))
        levels_included = sorted(
            {str(v) for v in sub["level"].dropna().tolist()}
        )

        group_rows: list[DimensionGroupRepresentation] = []
        for group in all_groups:
            g_count = int(len(rep_sub[rep_sub["demographic_group"] == group]))
            if g_count == 0:
                continue
            suppressed = g_count < min_cohort_size
            group_rows.append(
                DimensionGroupRepresentation(
                    demographic_group=group,
                    headcount=0 if suppressed else g_count,
                    is_suppressed=suppressed,
                    small_cohort_warning=suppressed,
                    suppression_reason=(
                        _suppression_message(g_count, min_cohort_size)
                        if suppressed
                        else None
                    ),
                    share_pct=(
                        round((g_count / rep_hc) * 100.0, 2)
                        if (not suppressed and rep_hc > 0)
                        else None
                    ),
                )
            )

        results.append(
            ManagementVsExecutiveRow(
                tier_key=tier_key,
                tier_label=tier_label,
                levels_included=levels_included,
                total_headcount=total_hc,
                reported_headcount=rep_hc,
                groups=group_rows,
            )
        )

    return results


def _detect_deterministic_findings(
    pay_gap: PayGapAnalyticsResponse,
    rep: RepresentationAnalyticsResponse,
    base_vs_bonus: list[BaseVsBonusGroupMetric],
) -> list[WorkforceIntelligenceFinding]:
    findings: list[WorkforceIntelligenceFinding] = []

    # 1. Compensation differences (raw & like-for-like)
    for grp in pay_gap.raw_groups:
        if grp.is_suppressed or grp.is_reference:
            continue
        gap_pct = grp.median_total_gap_pct
        if gap_pct is not None and abs(gap_pct) >= 3.0:
            severity: Literal["high", "medium", "low"] = (
                "high" if abs(gap_pct) >= 10.0 else "medium"
            )
            evidence = [
                f"Raw median total compensation for {grp.demographic_group} (n={grp.comp_sample_count}) is ${grp.median_total_compensation:,.0f}, a {gap_pct:+.2f}% difference vs. {pay_gap.reference_group}.",
            ]
            if grp.mean_total_gap_pct is not None:
                evidence.append(
                    f"Raw mean total compensation difference is {grp.mean_total_gap_pct:+.2f}% (${grp.mean_total_compensation:,.0f})."
                )
            bonus_row = next(
                (b for b in base_vs_bonus if b.demographic_group == grp.demographic_group and not b.is_suppressed),
                None,
            )
            if bonus_row and bonus_row.mean_bonus is not None and bonus_row.bonus_share_pct is not None:
                evidence.append(
                    f"Variable pay / bonus averages ${bonus_row.mean_bonus:,.0f} ({bonus_row.bonus_share_pct:.1f}% of mean total compensation)."
                )
            findings.append(
                WorkforceIntelligenceFinding(
                    id=f"comp-raw-{grp.demographic_group.lower().replace(' ', '-')}",
                    category="compensation_difference",
                    title=f"Aggregate compensation difference observed for {grp.demographic_group}",
                    severity=severity,
                    affected_cohort=grp.demographic_group,
                    sample_size=grp.comp_sample_count,
                    metric_value=f"{gap_pct:+.1f}% median total comp",
                    evidence=evidence,
                    recommended_investigation=(
                        "Inspect job-family and level distribution (like-for-like cells) to separate "
                        "level-mix effects from within-band pay dispersion."
                    ),
                    section_tab="compensation",
                )
            )

    for cell in pay_gap.like_for_like_cells:
        for cgrp in cell.groups:
            if cgrp.is_suppressed or cgrp.is_reference:
                continue
            gap = cgrp.median_total_gap_pct
            if gap is not None and abs(gap) >= 3.0:
                findings.append(
                    WorkforceIntelligenceFinding(
                        id=f"comp-l4l-{cell.job_family.lower().replace(' ', '-')}-{cell.level.lower()}-{cgrp.demographic_group.lower().replace(' ', '-')}",
                        category="compensation_difference",
                        title=f"Within-band pay dispersion in {cell.job_family} ({cell.level})",
                        severity="high" if abs(gap) >= 8.0 else "medium",
                        affected_cohort=f"{cgrp.demographic_group} — {cell.job_family} {cell.level}",
                        sample_size=cgrp.comp_sample_count,
                        metric_value=f"{gap:+.1f}% like-for-like median",
                        evidence=[
                            f"Within {cell.job_family} {cell.level}, {cgrp.demographic_group} (n={cgrp.comp_sample_count}) median total compensation is ${cgrp.median_total_compensation:,.0f} ({gap:+.2f}% vs. {cell.reference_group}, n={cell.reference_comp_sample_count}).",
                            f"Mean total compensation difference in this cell is {cgrp.mean_total_gap_pct:+.2f}%." if cgrp.mean_total_gap_pct is not None else "Computed strictly within identical job family and level.",
                        ],
                        recommended_investigation=(
                            "Review salary-band placement, tenure in level, and variable bonus calibration "
                            f"for {cell.job_family} {cell.level} with Compensation & HR partners."
                        ),
                        section_tab="compensation",
                    )
                )

    # 2. Leadership underrepresentation
    total_rep = rep.employee_coverage.reported_count
    overall_shares: dict[str, float] = {}
    for lvl_row in rep.representation_by_level:
        for grp in lvl_row.groups:
            if not grp.is_suppressed:
                overall_shares[grp.demographic_group] = overall_shares.get(
                    grp.demographic_group, 0.0
                ) + float(grp.headcount)

    if total_rep > 0 and rep.leadership_summary.reported_leadership_headcount > 0:
        for lgrp in rep.leadership_summary.groups:
            if lgrp.is_suppressed or lgrp.share_of_level_pct is None:
                continue
            overall_hc = overall_shares.get(lgrp.demographic_group, 0.0)
            overall_pct = (overall_hc / total_rep) * 100.0 if total_rep > 0 else 0.0
            diff_pp = lgrp.share_of_level_pct - overall_pct
            if diff_pp <= -6.0:
                findings.append(
                    WorkforceIntelligenceFinding(
                        id=f"lead-underrep-{lgrp.demographic_group.lower().replace(' ', '-')}",
                        category="leadership_underrepresentation",
                        title=f"Lower {lgrp.demographic_group} representation in leadership levels",
                        severity="high" if diff_pp <= -12.0 else "medium",
                        affected_cohort=f"{lgrp.demographic_group} (L6–L7+)",
                        sample_size=rep.leadership_summary.reported_leadership_headcount,
                        metric_value=f"{lgrp.share_of_level_pct:.1f}% leadership vs {overall_pct:.1f}% overall",
                        evidence=[
                            f"{lgrp.demographic_group} accounts for {lgrp.headcount} of {rep.leadership_summary.reported_leadership_headcount} reported leadership roles ({lgrp.share_of_level_pct:.1f}%).",
                            f"Across all reported levels, {lgrp.demographic_group} represents {overall_pct:.1f}% ({diff_pp:+.1f} percentage-point leadership gap).",
                        ],
                        recommended_investigation=(
                            "Examine L5-to-L6 promotion readiness criteria, sponsorship access, and external senior hiring slates."
                        ),
                        section_tab="leadership",
                    )
                )

    # 3. Promotion-rate disparities
    unsuppressed_prog = [
        p for p in rep.progression_and_retention
        if not p.is_suppressed and p.promotion_rate_pct is not None
    ]
    if len(unsuppressed_prog) >= 2:
        max_promo = max(unsuppressed_prog, key=lambda x: x.promotion_rate_pct or 0.0)
        for p in unsuppressed_prog:
            if p.demographic_group == max_promo.demographic_group:
                continue
            diff = (p.promotion_rate_pct or 0.0) - (max_promo.promotion_rate_pct or 0.0)
            if diff <= -3.0:
                findings.append(
                    WorkforceIntelligenceFinding(
                        id=f"promo-disp-{p.demographic_group.lower().replace(' ', '-')}",
                        category="promotion_disparity",
                        title=f"Promotion rate gap observed for {p.demographic_group}",
                        severity="high" if diff <= -6.0 else "medium",
                        affected_cohort=p.demographic_group,
                        sample_size=p.headcount,
                        metric_value=f"{p.promotion_rate_pct:.1f}% vs {max_promo.promotion_rate_pct:.1f}%",
                        evidence=[
                            f"{p.demographic_group} (n={p.headcount}) recorded a {p.promotion_rate_pct:.1f}% period promotion rate compared with {max_promo.promotion_rate_pct:.1f}% for {max_promo.demographic_group} (n={max_promo.headcount}).",
                            f"Retention rate in the same cohort is {p.retention_rate_pct:.1f}%." if p.retention_rate_pct is not None else "Retention tracked in same period.",
                        ],
                        recommended_investigation=(
                            "Audit promotion packet calibration rubrics and eligibility tenure across departments."
                        ),
                        section_tab="leadership",
                    )
                )

    # 4. Hiring conversion differences
    unsuppressed_funnel = [
        f for f in rep.hiring_funnel
        if not f.is_suppressed and f.applied_to_hired_pct is not None
    ]
    if len(unsuppressed_funnel) >= 2:
        max_hire = max(unsuppressed_funnel, key=lambda x: x.applied_to_hired_pct or 0.0)
        for f in unsuppressed_funnel:
            if f.demographic_group == max_hire.demographic_group:
                continue
            diff = (f.applied_to_hired_pct or 0.0) - (max_hire.applied_to_hired_pct or 0.0)
            if diff <= -2.0:
                findings.append(
                    WorkforceIntelligenceFinding(
                        id=f"funnel-conv-{f.demographic_group.lower().replace(' ', '-')}",
                        category="hiring_conversion_difference",
                        title=f"End-to-end hiring conversion difference for {f.demographic_group}",
                        severity="medium" if diff <= -4.0 else "low",
                        affected_cohort=f"{f.demographic_group} (Applicant Pool)",
                        sample_size=f.applied_count,
                        metric_value=f"{f.applied_to_hired_pct:.1f}% hired vs {max_hire.applied_to_hired_pct:.1f}%",
                        evidence=[
                            f"{f.demographic_group} converted {f.hired_count} of {f.applied_count} applicants ({f.applied_to_hired_pct:.1f}%) vs. {max_hire.applied_to_hired_pct:.1f}% for {max_hire.demographic_group}.",
                            f"Stage rates — Screen: {f.applied_to_screen_pct:.1f}%, Onsite: {f.screen_to_onsite_pct:.1f}%, Offer: {f.onsite_to_offer_pct:.1f}%." if f.applied_to_screen_pct is not None and f.screen_to_onsite_pct is not None and f.onsite_to_offer_pct is not None else "Stage conversion tracked across all funnel steps.",
                        ],
                        recommended_investigation=(
                            "Review drop-off stages in Evaluation Integrity and ensure structured rubric scoring is enforced."
                        ),
                        section_tab="hiring",
                    )
                )

    # 5. Unusual workforce / data-coverage patterns
    if pay_gap.data_coverage.suppressed_cohort_count > 0 or pay_gap.data_coverage.missing_compensation_count > 0:
        notes = list(pay_gap.data_coverage.data_quality_notes[:3])
        findings.append(
            WorkforceIntelligenceFinding(
                id="pattern-data-coverage-suppression",
                category="unusual_pattern",
                title="Small-cohort suppression & compensation data completeness notice",
                severity="low",
                affected_cohort="Undisclosed / Small Cohorts",
                sample_size=pay_gap.data_coverage.total_records,
                metric_value=f"{pay_gap.data_coverage.coverage_pct:.1f}% disclosure coverage",
                evidence=notes or [
                    f"{pay_gap.data_coverage.undisclosed_count} employee record(s) have undisclosed demographics; {pay_gap.data_coverage.missing_compensation_count} lack compensation values."
                ],
                recommended_investigation=(
                    "Maintain small-cohort privacy suppression and verify payroll feed completeness before drawing cross-team conclusions."
                ),
                section_tab="overview",
            )
        )

    sev_order = {"high": 0, "medium": 1, "low": 2}
    findings.sort(key=lambda item: (sev_order[item.severity], item.category, item.id))
    return findings


def compute_workforce_intelligence(
    session: Session,
    payload: WorkforceAnalyticsRequest,
    settings: Settings,
) -> WorkforceIntelligenceResponse:
    """Compute extended Workforce Equity & Intelligence metrics reusing core analytics."""
    min_cohort = _resolve_min_cohort(payload, settings)
    pay_gap = compute_pay_gap_analytics(session, payload, settings)
    rep = compute_representation_analytics(session, payload, settings)

    org = _load_org(session)
    if org is None:
        return WorkforceIntelligenceResponse(
            is_synthetic=True,
            synthetic_notice=SYNTHETIC_NOTICE,
            descriptive_disclaimer=DESCRIPTIVE_DISCLAIMER,
            min_cohort_size=min_cohort,
            base_vs_bonus=[],
            department_representation=[],
            job_family_representation=[],
            management_vs_executive=[],
            findings=[],
            finding_counts_by_severity={"high": 0, "medium": 0, "low": 0},
        )

    emp_df = _apply_filters(_employees_dataframe(session, org.id), payload)
    base_vs_bonus = _compute_base_vs_bonus(emp_df, min_cohort)
    dept_rep = _compute_dimension_representation(emp_df, "department", min_cohort)
    family_rep = _compute_dimension_representation(emp_df, "job_family", min_cohort)
    mgmt_exec = _compute_management_vs_executive(emp_df, min_cohort)
    findings = _detect_deterministic_findings(pay_gap, rep, base_vs_bonus)

    counts = {
        "high": sum(1 for f in findings if f.severity == "high"),
        "medium": sum(1 for f in findings if f.severity == "medium"),
        "low": sum(1 for f in findings if f.severity == "low"),
    }

    return WorkforceIntelligenceResponse(
        is_synthetic=True,
        synthetic_notice=SYNTHETIC_NOTICE,
        descriptive_disclaimer=DESCRIPTIVE_DISCLAIMER,
        min_cohort_size=min_cohort,
        base_vs_bonus=base_vs_bonus,
        department_representation=dept_rep,
        job_family_representation=family_rep,
        management_vs_executive=mgmt_exec,
        findings=findings,
        finding_counts_by_severity=counts,
    )
