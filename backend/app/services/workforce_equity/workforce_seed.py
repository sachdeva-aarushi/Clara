"""Deterministic idempotent synthetic workforce dataset for Northstar Technologies."""

from decimal import Decimal
import random
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.audit_event import AuditEvent
from app.models.organization import Organization
from app.models.workforce import HiringFunnelRecord, WorkforceEmployee
from app.seed.run import (
    DEMO_ORGANIZATION_INDUSTRY,
    DEMO_ORGANIZATION_NAME,
    DEMO_ORGANIZATION_SLUG,
)

DEFAULT_SNAPSHOT_PERIOD = "2026-Q4"

_LEVEL_CATALOG: dict[str, tuple[int, bool, int]] = {
    "L3": (3, False, 105_000),
    "L4": (4, False, 132_000),
    "L5": (5, False, 165_000),
    "L6": (6, True, 208_000),
    "L7+": (7, True, 258_000),
}

_JOB_SLOTS: list[tuple[str, str, float]] = [
    ("Engineering", "Software Engineering", 1.06),
    ("Product", "Product Management", 1.03),
    ("Go-To-Market", "Enterprise Sales", 0.96),
    ("People & Operations", "People Operations", 0.88),
]


def _get_or_create_demo_org(session: Session) -> Organization:
    org = session.scalar(
        select(Organization).where(Organization.slug == DEMO_ORGANIZATION_SLUG)
    )
    if org is None:
        org = Organization(
            name=DEMO_ORGANIZATION_NAME,
            slug=DEMO_ORGANIZATION_SLUG,
            industry=DEMO_ORGANIZATION_INDUSTRY,
            is_demo=True,
        )
        session.add(org)
        session.flush()
    return org


def _build_synthetic_employees(organization_id: Any) -> list[WorkforceEmployee]:
    """Generate 180 deterministic synthetic Northstar Technologies employee records."""
    rng = random.Random(20261212)

    # Cohort schedule guarantees:
    # - Software Engineering L5 has >= 15 Men and >= 12 Women (unsuppressed like-for-like cell)
    # - Software Engineering L4 has >= 12 Men and >= 11 Women (unsuppressed like-for-like cell)
    # - Product Management L5 has >= 10 Men and >= 10 Women (unsuppressed like-for-like cell)
    # - Non-binary / Other has 6 records (< 10 -> triggers small-cohort suppression)
    # - Undisclosed has 12 records (168 / 180 = 93.33% demographic coverage)
    # - 2 records have missing compensation to exercise data quality checks.
    plan: list[tuple[str, str, str, str | None, bool]] = []

    # 1) Unsuppressed core Software Engineering L4 & L5 cells
    for _ in range(12):
        plan.append(("Engineering", "Software Engineering", "L4", "Men", True))
    for _ in range(10):
        plan.append(("Engineering", "Software Engineering", "L4", "Women", True))
    for _ in range(18):
        plan.append(("Engineering", "Software Engineering", "L5", "Men", True))
    for _ in range(14):
        plan.append(("Engineering", "Software Engineering", "L5", "Women", True))

    # 2) Unsuppressed Product Management L5 cell
    for _ in range(11):
        plan.append(("Product", "Product Management", "L5", "Men", True))
    for _ in range(10):
        plan.append(("Product", "Product Management", "L5", "Women", True))

    # 3) L3 entry & mid-level Go-To-Market / People & Operations
    for _ in range(10):
        plan.append(("Engineering", "Software Engineering", "L3", "Men", True))
    for _ in range(10):
        plan.append(("Engineering", "Software Engineering", "L3", "Women", True))
    for _ in range(12):
        plan.append(("Go-To-Market", "Enterprise Sales", "L4", "Men", True))
    for _ in range(10):
        plan.append(("Go-To-Market", "Enterprise Sales", "L4", "Women", True))
    for _ in range(6):
        plan.append(("People & Operations", "People Operations", "L4", "Men", True))
    for _ in range(8):
        plan.append(("People & Operations", "People Operations", "L4", "Women", True))

    # 4) Leadership levels (L6, L7+) illustrating representation tapering
    for _ in range(15):
        plan.append(("Engineering", "Software Engineering", "L6", "Men", True))
    for _ in range(6):
        plan.append(("Engineering", "Software Engineering", "L6", "Women", True))
    for _ in range(8):
        plan.append(("Engineering", "Software Engineering", "L7+", "Men", True))
    for _ in range(2):
        plan.append(("Product", "Product Management", "L7+", "Women", True))

    # 5) Intentionally small cohort (< 10) for small-cell suppression demo
    for idx in range(6):
        dept, fam, _ = _JOB_SLOTS[idx % 3]
        lvl = ("L4", "L5", "L4", "L5", "L3", "L6")[idx]
        plan.append((dept, fam, lvl, "Non-binary / Other", True))

    # 6) Undisclosed demographic group (12 employees -> 168/180 = 93.33% coverage)
    for idx in range(12):
        dept, fam, _ = _JOB_SLOTS[idx % 4]
        lvl = ("L3", "L4", "L5", "L5", "L4", "L6")[idx % 6]
        plan.append((dept, fam, lvl, None, False))

    assert len(plan) == 180

    fam_mult = {fam: mult for _, fam, mult in _JOB_SLOTS}
    employees: list[WorkforceEmployee] = []
    for idx, (dept, fam, lvl, group, reported) in enumerate(plan, start=1):
        rank, is_lead, base_anchor = _LEVEL_CATALOG[lvl]
        mult = fam_mult[fam]
        noise = rng.uniform(-0.04, 0.05)

        # Synthetic descriptive pay pattern: slight gap in higher-level & raw mix
        group_adj = 1.0
        if group == "Women":
            group_adj = 0.965 if rank >= 5 else 0.985
        elif group == "Non-binary / Other":
            group_adj = 0.97

        base_val = round(base_anchor * mult * group_adj * (1.0 + noise), 2)
        bonus_mult = 1.12 if rank <= 4 else (1.18 if rank == 5 else 1.26)
        total_val = round(base_val * bonus_mult, 2)

        # 2 deterministic missing-compensation rows
        base_decimal: Decimal | None = Decimal(f"{base_val:.2f}")
        total_decimal: Decimal | None = Decimal(f"{total_val:.2f}")
        if idx == 175:
            base_decimal = None
            total_decimal = None
        elif idx == 179:
            total_decimal = None

        tenure = round(1.0 + (rank - 3) * 1.4 + rng.uniform(0.0, 2.2), 2)
        if group == "Men":
            promoted = (idx % 7 == 0) and rank < 7
            retained = idx % 17 != 0
        elif group == "Women":
            promoted = (idx % 9 == 0) and rank < 7
            retained = idx % 14 != 0
        else:
            promoted = idx % 11 == 0
            retained = True

        employees.append(
            WorkforceEmployee(
                organization_id=organization_id,
                snapshot_period=DEFAULT_SNAPSHOT_PERIOD,
                employee_code=f"NS-EMP-{idx:04d}",
                department=dept,
                job_family=fam,
                level=lvl,
                level_rank=rank,
                is_leadership=is_lead,
                demographic_group=group,
                demographic_reported=reported,
                base_salary=base_decimal,
                total_compensation=total_decimal,
                tenure_years=Decimal(f"{tenure:.2f}"),
                promoted_in_period=promoted,
                retained_in_period=retained,
                is_demo=True,
            )
        )

    return employees


def _build_synthetic_funnel(organization_id: Any) -> list[HiringFunnelRecord]:
    """Generate 180 deterministic synthetic Northstar Technologies hiring-funnel records."""
    # Group breakdown (total=180, reported=168 -> 93.33% coverage):
    # - Men: 90 applied -> 62 screen -> 38 onsite -> 20 offer -> 15 hired
    # - Women: 70 applied -> 48 screen -> 26 onsite -> 13 offer -> 10 hired
    # - Non-binary / Other: 8 applied (< 10 -> suppressed!) -> 5 screen -> 3 onsite -> 1 offer -> 1 hired
    # - Undisclosed: 12 applied -> 8 screen -> 4 onsite -> 2 offer -> 1 hired
    specs: list[tuple[str | None, bool, int, int, int, int, int]] = [
        ("Men", True, 90, 62, 38, 20, 15),
        ("Women", True, 70, 48, 26, 13, 10),
        ("Non-binary / Other", True, 8, 5, 3, 1, 1),
        (None, False, 12, 8, 4, 2, 1),
    ]

    records: list[HiringFunnelRecord] = []
    counter = 1
    levels = ("L3", "L4", "L5", "L5", "L6")

    for group, reported, applied_n, screen_n, onsite_n, offer_n, hired_n in specs:
        for i in range(applied_n):
            dept, fam, _ = _JOB_SLOTS[i % len(_JOB_SLOTS)]
            lvl = levels[i % len(levels)]
            records.append(
                HiringFunnelRecord(
                    organization_id=organization_id,
                    snapshot_period=DEFAULT_SNAPSHOT_PERIOD,
                    record_code=f"NS-FUN-{counter:04d}",
                    department=dept,
                    job_family=fam,
                    level=lvl,
                    demographic_group=group,
                    demographic_reported=reported,
                    stage_applied=True,
                    stage_screen=i < screen_n,
                    stage_onsite=i < onsite_n,
                    stage_offer=i < offer_n,
                    stage_hired=i < hired_n,
                    is_demo=True,
                )
            )
            counter += 1

    assert len(records) == 180
    return records


def seed_workforce_equity(session: Session) -> dict[str, Any]:
    """Idempotently seed Northstar Technologies' synthetic workforce and funnel datasets."""
    org = _get_or_create_demo_org(session)

    existing_emp_codes = set(
        session.scalars(
            select(WorkforceEmployee.employee_code).where(
                WorkforceEmployee.organization_id == org.id,
                WorkforceEmployee.snapshot_period == DEFAULT_SNAPSHOT_PERIOD,
            )
        ).all()
    )
    employees_to_add = [
        emp
        for emp in _build_synthetic_employees(org.id)
        if emp.employee_code not in existing_emp_codes
    ]
    if employees_to_add:
        session.add_all(employees_to_add)
        session.flush()

    existing_funnel_codes = set(
        session.scalars(
            select(HiringFunnelRecord.record_code).where(
                HiringFunnelRecord.organization_id == org.id,
                HiringFunnelRecord.snapshot_period == DEFAULT_SNAPSHOT_PERIOD,
            )
        ).all()
    )
    funnel_to_add = [
        rec
        for rec in _build_synthetic_funnel(org.id)
        if rec.record_code not in existing_funnel_codes
    ]
    if funnel_to_add:
        session.add_all(funnel_to_add)
        session.flush()

    created = bool(employees_to_add or funnel_to_add)
    if created:
        session.add(
            AuditEvent(
                organization_id=org.id,
                actor="system:seed",
                entity_type="workforce_snapshot",
                entity_id=DEFAULT_SNAPSHOT_PERIOD,
                action="workforce_seeded",
                details={
                    "snapshot_period": DEFAULT_SNAPSHOT_PERIOD,
                    "employees_added": len(employees_to_add),
                    "funnel_records_added": len(funnel_to_add),
                    "is_demo": True,
                },
            )
        )

    return {
        "organization_id": str(org.id),
        "snapshot_period": DEFAULT_SNAPSHOT_PERIOD,
        "employees_created": len(employees_to_add),
        "funnel_records_created": len(funnel_to_add),
        "created": created,
    }
