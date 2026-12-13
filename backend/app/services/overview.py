"""Service layer aggregating Hiring Operations Overview metrics from persisted database records."""

from datetime import datetime, timezone
from typing import Literal
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import Settings
from app.models.audit_event import AuditEvent
from app.models.candidate import Candidate
from app.models.decision_record import DecisionRecord
from app.models.finding import Finding
from app.models.interview import Interview
from app.models.organization import Organization
from app.models.role import Role
from app.schemas.overview import (
    ActiveRequisitionItem,
    AggregateDemographicSummary,
    CandidateActivityItem,
    FunnelStageSummary,
    HiringOperationsOverviewResponse,
    IntegrityAlertItem,
    OverviewAggregateComposition,
    OverviewKPIs,
    RecentActivityItem,
    UpcomingInterviewItem,
    WorkforceOverviewSummary,
)
from app.models.workforce_import import WorkforceImport
from app.schemas.workforce_equity import WorkforceAnalyticsRequest
from app.seed.run import DEMO_ORGANIZATION_NAME, DEMO_ORGANIZATION_SLUG
from app.services.workforce_equity.analytics import compute_representation_analytics
from app.services.workforce_equity.historical_intelligence import compute_full_workforce_intelligence

_STAGE_LABELS: dict[str, str] = {
    "role_integrity": "Role Integrity",
    "evaluation_integrity": "Evaluation Integrity",
    "evaluation_comparison": "Evaluation Comparison",
    "decision_transparency": "Decision Transparency",
}


def _derive_hiring_manager(role: Role) -> str:
    if role.approved_by and role.approved_by != "system:seed":
        return role.approved_by
    if role.approved_by == "system:seed":
        return f"{role.role_family} Hiring Lead"
    return "Pending Assignment"


def _derive_requisition_stage(
    role: Role,
    role_interviews: list[Interview],
    role_decisions: list[DecisionRecord],
) -> str:
    if any(record.status == "approved" for record in role_decisions):
        return "Decision Signed Off"
    if role_decisions:
        return "Decision Review"
    if any(interview.status == "analyzed" for interview in role_interviews):
        return "Evidence Analyzed"
    if any(interview.status == "transcribed" for interview in role_interviews):
        return "Interview Review"
    if role_interviews:
        return "Interviews Scheduled"
    if role.status == "approved":
        return "Rubric Approved"
    return "Role Audit"


def _derive_requisition_priority(
    role: Role,
    open_findings: list[Finding],
    role_interviews: list[Interview],
) -> Literal["High", "Medium", "Standard"]:
    if any(finding.severity == "high" for finding in open_findings):
        return "High"
    if open_findings or role_interviews:
        return "Medium"
    if role.status != "approved":
        return "Medium"
    return "Standard"


def _derive_candidate_stage(
    candidate_interviews: list[Interview],
    candidate_decisions: list[DecisionRecord],
) -> tuple[str, str, datetime | None]:
    if candidate_decisions:
        latest_decision = max(candidate_decisions, key=lambda d: d.updated_at)
        if latest_decision.status == "approved":
            return (
                "Decision Approved",
                "Human-signed decision record finalized",
                latest_decision.updated_at,
            )
        if latest_decision.status == "changes_requested":
            return (
                "Changes Requested",
                "Additional evidence requested on decision record",
                latest_decision.updated_at,
            )
        return (
            "Decision Draft",
            "Decision record compiled for human sign-off",
            latest_decision.updated_at,
        )

    if candidate_interviews:
        latest_interview = max(candidate_interviews, key=lambda i: i.updated_at)
        eval_count = len(latest_interview.evaluations)
        if latest_interview.status == "analyzed":
            return (
                "Evidence Analyzed",
                f"Competency evidence extracted ({eval_count} evaluator review{'s' if eval_count != 1 else ''})",
                latest_interview.analyzed_at or latest_interview.updated_at,
            )
        if latest_interview.status == "transcribed":
            return (
                "Interview Completed",
                f"Verified transcript ready ({eval_count} evaluator review{'s' if eval_count != 1 else ''})",
                latest_interview.transcribed_at or latest_interview.updated_at,
            )
        return (
            "Interview Scheduled",
            "Scheduled for structured rubric interview",
            latest_interview.updated_at,
        )

    return ("Applied", "Candidate profile created", None)


def _finding_target_href(stage: str) -> str:
    if stage == "role_integrity":
        return "/role-integrity"
    if stage == "decision_transparency":
        return "/decision-records"
    return "/evaluation-integrity"


def _format_audit_event(event: AuditEvent) -> RecentActivityItem | None:
    details = event.details or {}
    entity_type = event.entity_type
    action = event.action

    if entity_type == "role":
        title = str(details.get("title") or "Role Rubric")
        if action == "approved":
            return RecentActivityItem(
                event_id=event.id,
                category="jd_audit",
                title=f"Role rubric approved: {title}",
                description=f"Rubric version {details.get('rubric_version', 1)} approved for structured interviews.",
                actor=event.actor,
                timestamp=event.created_at,
                target_href="/role-integrity",
            )
        return RecentActivityItem(
            event_id=event.id,
            category="jd_audit",
            title=f"Job description audited: {title}",
            description=f"Criteria audit completed ({details.get('finding_count', 0)} findings flagged).",
            actor=event.actor,
            timestamp=event.created_at,
            target_href="/role-integrity",
        )

    if entity_type in ("interview", "evaluation_comparison"):
        if entity_type == "evaluation_comparison":
            return RecentActivityItem(
                event_id=event.id,
                category="interview",
                title="Evaluator feedback comparison completed",
                description=f"Cross-candidate evaluation check flagged {details.get('finding_count', 0)} item(s) for review.",
                actor=event.actor,
                timestamp=event.created_at,
                target_href="/evaluation-integrity",
            )
        action_label = {
            "transcribed": "Interview transcript verified",
            "analyzed": "Interview evidence analyzed",
            "transcript_updated": "Interview transcript updated",
            "created": "Candidate interview scheduled",
        }.get(action, f"Interview {action}")
        return RecentActivityItem(
            event_id=event.id,
            category="interview",
            title=action_label,
            description="Structured interview record updated in Evaluation Integrity.",
            actor=event.actor,
            timestamp=event.created_at,
            target_href="/evaluation-integrity",
        )

    if entity_type == "finding":
        status_label = str(details.get("review_status") or action).replace("_", " ")
        return RecentActivityItem(
            event_id=event.id,
            category="finding_review",
            title=f"Integrity finding marked {status_label}",
            description=str(details.get("review_rationale") or "Human reviewer recorded a disposition."),
            actor=event.actor,
            timestamp=event.created_at,
            target_href="/evaluation-integrity",
        )

    if entity_type == "decision_record":
        if action in ("signed_off", "approved"):
            return RecentActivityItem(
                event_id=event.id,
                category="decision_record",
                title="Decision record human sign-off recorded",
                description=f"Status updated to {str(details.get('status', 'reviewed')).replace('_', ' ')}.",
                actor=event.actor,
                timestamp=event.created_at,
                target_href="/decision-records",
            )
        return RecentActivityItem(
            event_id=event.id,
            category="decision_record",
            title="Decision record compiled",
            description="Evidence-grounded rationale draft prepared for human review.",
            actor=event.actor,
            timestamp=event.created_at,
            target_href="/decision-records",
        )

    if entity_type == "organization":
        return RecentActivityItem(
            event_id=event.id,
            category="workspace",
            title="Northstar Technologies workspace initialized",
            description="Synthetic enterprise hiring workspace seeded for demonstration.",
            actor=event.actor,
            timestamp=event.created_at,
            target_href="/",
        )

    return None


def get_hiring_operations_overview(
    session: Session,
    *,
    settings: Settings,
    department: str | None = None,
) -> HiringOperationsOverviewResponse:
    """Build consolidated Hiring Operations Overview from persisted database tables."""
    org = session.scalar(
        select(Organization).where(Organization.slug == DEMO_ORGANIZATION_SLUG)
    )
    if org is None:
        org = session.scalar(select(Organization).order_by(Organization.created_at.asc()))

    org_name = org.name if org is not None else DEMO_ORGANIZATION_NAME
    is_demo = org.is_demo if org is not None else True

    roles_stmt = (
        select(Role)
        .options(selectinload(Role.findings))
        .order_by(Role.updated_at.desc())
    )
    roles = list(session.scalars(roles_stmt).all())
    all_departments = sorted({role.role_family for role in roles if role.role_family})

    normalized_dept = department.strip() if department and department.strip() else None
    filtered_roles = (
        [r for r in roles if r.role_family.lower() == normalized_dept.lower()]
        if normalized_dept
        else roles
    )
    filtered_role_ids = {r.id for r in filtered_roles}

    candidates = list(
        session.scalars(
            select(Candidate).order_by(Candidate.updated_at.desc())
        ).all()
    )
    interviews = list(
        session.scalars(
            select(Interview)
            .options(
                selectinload(Interview.candidate),
                selectinload(Interview.role),
                selectinload(Interview.evaluations),
            )
            .order_by(Interview.updated_at.desc())
        ).all()
    )
    findings = list(
        session.scalars(select(Finding).order_by(Finding.created_at.desc())).all()
    )
    decisions = list(
        session.scalars(
            select(DecisionRecord).order_by(DecisionRecord.updated_at.desc())
        ).all()
    )
    audit_events = list(
        session.scalars(
            select(AuditEvent).order_by(AuditEvent.created_at.desc()).limit(25)
        ).all()
    )

    if normalized_dept:
        candidates = [c for c in candidates if c.role_id in filtered_role_ids]
        interviews = [i for i in interviews if i.role_id in filtered_role_ids]
        decisions = [d for d in decisions if d.role_id in filtered_role_ids]
        findings = [
            f
            for f in findings
            if (f.role_id in filtered_role_ids)
            or (
                f.interview_id is not None
                and any(i.id == f.interview_id for i in interviews)
            )
        ]

    # Index relations by role_id and candidate_id
    candidates_by_role: dict[uuid.UUID, list[Candidate]] = {}
    for cand in candidates:
        candidates_by_role.setdefault(cand.role_id, []).append(cand)

    interviews_by_role: dict[uuid.UUID, list[Interview]] = {}
    interviews_by_candidate: dict[uuid.UUID, list[Interview]] = {}
    for iv in interviews:
        interviews_by_role.setdefault(iv.role_id, []).append(iv)
        interviews_by_candidate.setdefault(iv.candidate_id, []).append(iv)

    decisions_by_role: dict[uuid.UUID, list[DecisionRecord]] = {}
    decisions_by_candidate: dict[uuid.UUID, list[DecisionRecord]] = {}
    for dec in decisions:
        decisions_by_role.setdefault(dec.role_id, []).append(dec)
        decisions_by_candidate.setdefault(dec.candidate_id, []).append(dec)

    active_recruitment: list[ActiveRequisitionItem] = []
    for role in filtered_roles:
        role_open_findings = [f for f in role.findings if f.review_status == "open"]
        role_interviews = interviews_by_role.get(role.id, [])
        role_decisions = decisions_by_role.get(role.id, [])
        role_candidates = candidates_by_role.get(role.id, [])
        stage_label = _derive_requisition_stage(role, role_interviews, role_decisions)
        priority = _derive_requisition_priority(role, role_open_findings, role_interviews)
        active_recruitment.append(
            ActiveRequisitionItem(
                role_id=role.id,
                position=role.title,
                department=role.role_family,
                seniority=role.seniority,
                hiring_manager=_derive_hiring_manager(role),
                openings=1,
                candidates_count=len(role_candidates),
                stage=stage_label,
                priority=priority,
                role_status=role.status,
                open_findings_count=len(role_open_findings),
                updated_at=role.updated_at,
            )
        )

    role_lookup = {r.id: r for r in roles}
    candidate_activity: list[CandidateActivityItem] = []
    for cand in candidates:
        role = role_lookup.get(cand.role_id)
        stage_label, summary, last_ts = _derive_candidate_stage(
            interviews_by_candidate.get(cand.id, []),
            decisions_by_candidate.get(cand.id, []),
        )
        candidate_activity.append(
            CandidateActivityItem(
                candidate_id=cand.id,
                candidate_code=cand.candidate_code,
                display_name=cand.display_name,
                role_id=cand.role_id,
                applied_position=role.title if role else "Assigned Role",
                department=role.role_family if role else "General",
                application_stage=stage_label,
                activity_summary=summary,
                last_activity_at=last_ts or cand.updated_at,
            )
        )

    interview_items: list[UpcomingInterviewItem] = []
    # Prioritize scheduled interviews first, then recent completed/analyzed interviews
    sorted_interviews = sorted(
        interviews,
        key=lambda iv: (0 if iv.status == "scheduled" else 1, -iv.updated_at.timestamp()),
    )
    for iv in sorted_interviews:
        ts = iv.transcribed_at or iv.analyzed_at or iv.created_at
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        interviewer = (
            iv.evaluations[0].evaluator_name
            if iv.evaluations
            else "Interviewer Panel"
        )
        iv_status: Literal["scheduled", "transcribed", "analyzed"] = (
            iv.status
            if iv.status in ("scheduled", "transcribed", "analyzed")
            else "scheduled"
        )
        interview_items.append(
            UpcomingInterviewItem(
                interview_id=iv.id,
                candidate_id=iv.candidate_id,
                candidate_name=iv.candidate.display_name if iv.candidate else "Candidate",
                role_id=iv.role_id,
                position=iv.role.title if iv.role else "Role",
                department=iv.role.role_family if iv.role else "General",
                interviewer=interviewer,
                scheduled_date=ts.strftime("%b %d, %Y"),
                scheduled_time=ts.strftime("%H:%M UTC"),
                timestamp=ts,
                status=iv_status,
                action_href="/evaluation-integrity",
            )
        )

    integrity_monitoring: list[IntegrityAlertItem] = []
    severity_rank = {"high": 0, "medium": 1, "low": 2}
    sorted_findings = sorted(
        findings,
        key=lambda f: (
            0 if f.review_status == "open" else 1,
            severity_rank.get(f.severity, 3),
            -f.created_at.timestamp(),
        ),
    )
    for finding in sorted_findings:
        sev: Literal["low", "medium", "high"] = (
            finding.severity
            if finding.severity in ("low", "medium", "high")
            else "medium"
        )
        integrity_monitoring.append(
            IntegrityAlertItem(
                finding_id=finding.id,
                stage=finding.stage,
                stage_label=_STAGE_LABELS.get(finding.stage, finding.stage),
                category=finding.category,
                severity=sev,
                description=finding.rationale,
                review_status=finding.review_status,
                created_at=finding.created_at,
                target_href=_finding_target_href(finding.stage),
            )
        )

    recent_activity: list[RecentActivityItem] = []
    for event in audit_events:
        formatted = _format_audit_event(event)
        if formatted is not None:
            recent_activity.append(formatted)
        if len(recent_activity) >= 12:
            break

    # Aggregate funnel & demographic composition (strictly separated from individual evaluations)
    wf_req = WorkforceAnalyticsRequest(
        department=normalized_dept,
        min_cohort_size=settings.min_cohort_size,
    )
    rep = compute_representation_analytics(session, wf_req, settings)
    full_intel = compute_full_workforce_intelligence(session, wf_req, settings)
    funnel_totals = {
        "applied": sum(row.applied_count for row in rep.hiring_funnel),
        "screen": sum(row.screen_count for row in rep.hiring_funnel),
        "onsite": sum(row.onsite_count for row in rep.hiring_funnel),
        "offer": sum(row.offer_count for row in rep.hiring_funnel),
        "hired": sum(row.hired_count for row in rep.hiring_funnel),
    }
    applied_base = funnel_totals["applied"]
    funnel_stages = [
        FunnelStageSummary(
            stage_key=key,
            label=label,
            count=funnel_totals[key],
            conversion_rate_pct=round((funnel_totals[key] / applied_base) * 100, 1)
            if applied_base > 0
            else None,
        )
        for key, label in [
            ("applied", "Applied"),
            ("screen", "Screen"),
            ("onsite", "Onsite"),
            ("offer", "Offer"),
            ("hired", "Hired"),
        ]
    ]

    demographic_groups: list[AggregateDemographicSummary] = []
    for row in rep.hiring_funnel:
        demographic_groups.append(
            AggregateDemographicSummary(
                group=row.demographic_group,
                count=None if row.is_suppressed else row.applied_count,
                share_pct=round((row.applied_count / applied_base) * 100, 1)
                if (not row.is_suppressed and applied_base > 0)
                else None,
                suppressed=row.is_suppressed,
                suppression_reason=row.suppression_reason,
            )
        )

    # Merge workforce departments into filter list so department selector covers all seeded org units
    combined_departments = sorted(
        set(all_departments) | set(rep.available_filters.departments)
    )
    stages = sorted({item.stage for item in active_recruitment})

    kpis = OverviewKPIs(
        active_requisitions=len(filtered_roles),
        open_positions=sum(item.openings for item in active_recruitment),
        total_candidates=len(candidates),
        scheduled_interviews=sum(1 for iv in interviews if iv.status == "scheduled"),
        completed_interviews=sum(
            1 for iv in interviews if iv.status in ("transcribed", "analyzed")
        ),
        open_integrity_findings=sum(
            1 for finding in findings if finding.review_status == "open"
        ),
    )

    active_datasets_count = len(
        list(
            session.scalars(
                select(WorkforceImport.id).where(
                    WorkforceImport.is_active.is_(True),
                    WorkforceImport.status == "imported",
                )
            ).all()
        )
    )

    return HiringOperationsOverviewResponse(
        organization_name=org_name,
        is_demo=is_demo,
        departments=combined_departments,
        stages=stages,
        kpis=kpis,
        workforce_summary=WorkforceOverviewSummary(
            workforce_headcount=full_intel.kpis.total_workforce,
            leadership_representation_pct=full_intel.kpis.leadership_representation_pct or 0.0,
            active_datasets_count=active_datasets_count,
        ),
        active_recruitment=active_recruitment,
        candidate_activity=candidate_activity,
        interviews=interview_items,
        integrity_monitoring=integrity_monitoring,
        recent_activity=recent_activity,
        aggregate_composition=OverviewAggregateComposition(
            snapshot_period=rep.period,
            total_funnel_records=rep.funnel_coverage.total_records,
            demographic_coverage_pct=rep.funnel_coverage.coverage_pct,
            min_cohort_size=rep.min_cohort_size,
            funnel_stages=funnel_stages,
            demographic_groups=demographic_groups,
            privacy_notice=(
                "Voluntary aggregate applicant pool composition only. Individual demographic "
                "data is strictly separated from candidate evaluations and cohorts below "
                f"{rep.min_cohort_size} are suppressed."
            ),
        ),
    )
