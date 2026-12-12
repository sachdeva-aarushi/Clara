"""Notifications service aggregating persisted findings and pending operational reviews."""

from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import Settings
from app.models.finding import Finding
from app.models.interview import Interview
from app.models.role import Role
from app.schemas.notifications import NotificationItem, NotificationListResponse
from app.schemas.workforce_equity import WorkforceAnalyticsRequest
from app.services.workforce_equity.intelligence import compute_workforce_intelligence


def get_persisted_notifications(
    session: Session,
    *,
    settings: Settings,
) -> NotificationListResponse:
    """Build actionable notifications from persisted findings, pending interviews, JDs, and workforce signals."""
    items: list[NotificationItem] = []
    now = datetime.now(timezone.utc)

    # 1. Open Stage 1 & Stage 2 findings
    open_findings = list(
        session.scalars(
            select(Finding)
            .where(Finding.review_status == "open")
            .order_by(Finding.created_at.desc())
            .limit(15)
        ).all()
    )
    for f in open_findings:
        sev = f.severity if f.severity in ("high", "medium", "low") else "medium"
        if f.stage == "role_integrity":
            items.append(
                NotificationItem(
                    id=f"finding-{f.id}",
                    category="jd_attention",
                    severity=sev,  # type: ignore[arg-type]
                    title=f"JD requiring attention ({f.category.replace('_', ' ')})",
                    description=f.rationale,
                    record_type="role",
                    record_id=str(f.role_id or f.source_record_id),
                    target_href="/role-integrity",
                    created_at=f.created_at,
                )
            )
        elif f.stage == "evaluation_comparison":
            items.append(
                NotificationItem(
                    id=f"finding-{f.id}",
                    category="evaluation_inconsistency",
                    severity=sev,  # type: ignore[arg-type]
                    title="Potential evaluation inconsistency flagged",
                    description=f.rationale,
                    record_type="comparison",
                    record_id=str(f.comparison_id or f.source_record_id),
                    target_href="/evaluation-integrity",
                    created_at=f.created_at,
                )
            )
        else:
            items.append(
                NotificationItem(
                    id=f"finding-{f.id}",
                    category="pending_interview_review",
                    severity=sev,  # type: ignore[arg-type]
                    title=f"Evaluation finding ({f.category.replace('_', ' ')})",
                    description=f.rationale,
                    record_type="interview",
                    record_id=str(f.interview_id or f.source_record_id),
                    target_href="/evaluation-integrity",
                    created_at=f.created_at,
                )
            )

    # 2. Interviews awaiting transcript verification or analysis
    pending_interviews = list(
        session.scalars(
            select(Interview)
            .options(selectinload(Interview.candidate), selectinload(Interview.role))
            .where(Interview.status.in_(["scheduled", "transcribed"]))
            .order_by(Interview.updated_at.desc())
            .limit(6)
        ).all()
    )
    for iv in pending_interviews:
        cand_name = iv.candidate.display_name if iv.candidate else "Candidate"
        role_title = iv.role.title if iv.role else "Role"
        items.append(
            NotificationItem(
                id=f"interview-pending-{iv.id}",
                category="pending_interview_review",
                severity="medium",
                title=f"Pending interview review: {cand_name}",
                description=(
                    f"{cand_name} ({role_title}) is currently '{iv.status}' and ready for "
                    "competency evidence extraction in Evaluation Integrity."
                ),
                record_type="interview",
                record_id=str(iv.id),
                target_href="/evaluation-integrity",
                created_at=iv.updated_at,
            )
        )

    # 3. Draft roles awaiting approval
    draft_roles = list(
        session.scalars(
            select(Role)
            .where(Role.status != "approved")
            .order_by(Role.updated_at.desc())
            .limit(5)
        ).all()
    )
    for role in draft_roles:
        items.append(
            NotificationItem(
                id=f"role-draft-{role.id}",
                category="jd_attention",
                severity="medium",
                title=f"JD awaiting approval: {role.title}",
                description=f"{role.role_family} ({role.seniority}) rubric v{role.rubric_version} is awaiting human sign-off.",
                record_type="role",
                record_id=str(role.id),
                target_href="/role-integrity",
                created_at=role.updated_at,
            )
        )

    # 4. Deterministic Workforce Equity findings
    wf_intel = compute_workforce_intelligence(
        session,
        WorkforceAnalyticsRequest(min_cohort_size=settings.min_cohort_size),
        settings,
    )
    for wf_finding in wf_intel.findings[:4]:
        if wf_finding.category == "compensation_difference":
            cat = "compensation_anomaly"
        elif wf_finding.category == "leadership_underrepresentation":
            cat = "leadership_representation"
        else:
            continue
        items.append(
            NotificationItem(
                id=f"wf-{wf_finding.id}",
                category=cat,  # type: ignore[arg-type]
                severity=wf_finding.severity,
                title=wf_finding.title,
                description=f"{wf_finding.affected_cohort}: {wf_finding.metric_value} (n={wf_finding.sample_size}).",
                record_type="workforce_finding",
                record_id=wf_finding.id,
                target_href="/workforce-equity",
                created_at=now,
            )
        )

    sev_rank = {"high": 0, "medium": 1, "low": 2}
    items.sort(key=lambda i: (sev_rank.get(i.severity, 3), -i.created_at.timestamp()))

    return NotificationListResponse(
        items=items,
        total=len(items),
        high_count=sum(1 for i in items if i.severity == "high"),
    )
