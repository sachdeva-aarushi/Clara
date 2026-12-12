"""Idempotent foundation database seed CLI (`python -m app.seed.run`)."""

import sys
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import (
    check_database_health,
    get_session_factory,
    sanitize_database_error,
)
from app.models.audit_event import AuditEvent
from app.models.organization import Organization

DEMO_ORGANIZATION_NAME = "Northstar Technologies"
DEMO_ORGANIZATION_SLUG = "northstar-technologies"
DEMO_ORGANIZATION_INDUSTRY = "Enterprise Software"


def seed_foundation(session: Session) -> dict[str, Any]:
    """Idempotently seed Northstar Technologies and its baseline audit event."""
    organization = session.scalar(
        select(Organization).where(Organization.slug == DEMO_ORGANIZATION_SLUG)
    )
    organization_created = False

    if organization is None:
        organization = Organization(
            name=DEMO_ORGANIZATION_NAME,
            slug=DEMO_ORGANIZATION_SLUG,
            industry=DEMO_ORGANIZATION_INDUSTRY,
            is_demo=True,
        )
        session.add(organization)
        session.flush()
        organization_created = True
    else:
        organization.name = DEMO_ORGANIZATION_NAME
        organization.industry = DEMO_ORGANIZATION_INDUSTRY
        organization.is_demo = True
        session.flush()

    entity_id = str(organization.id)
    audit_event = session.scalar(
        select(AuditEvent).where(
            AuditEvent.organization_id == organization.id,
            AuditEvent.actor == "system:seed",
            AuditEvent.entity_type == "organization",
            AuditEvent.entity_id == entity_id,
            AuditEvent.action == "seeded",
        )
    )
    audit_event_created = False

    if audit_event is None:
        audit_event = AuditEvent(
            organization_id=organization.id,
            actor="system:seed",
            entity_type="organization",
            entity_id=entity_id,
            action="seeded",
            details={
                "organization_slug": organization.slug,
                "organization_name": organization.name,
                "is_demo": organization.is_demo,
                "seed_scope": "foundation",
            },
        )
        session.add(audit_event)
        session.flush()
        audit_event_created = True

    return {
        "organization_id": str(organization.id),
        "organization_slug": organization.slug,
        "organization_created": organization_created,
        "audit_event_id": str(audit_event.id),
        "audit_event_created": audit_event_created,
    }


def main() -> int:
    """CLI entrypoint to verify DB connectivity and seed foundation data."""
    settings = get_settings()

    if not settings.is_database_configured:
        print(
            "Seed aborted: DATABASE_URL is missing or set to a placeholder value. "
            "Configure a valid PostgreSQL connection string in backend/.env.",
            file=sys.stderr,
        )
        return 1

    db_status, db_detail = check_database_health(settings)
    if db_status != "connected":
        print(
            f"Seed aborted: database is {db_status} ({db_detail or 'connection failed'}).",
            file=sys.stderr,
        )
        return 1

    session_factory = get_session_factory(settings)
    if session_factory is None:
        print("Seed aborted: unable to initialize database session factory.", file=sys.stderr)
        return 1

    session = session_factory()
    try:
        from app.services.evaluation_integrity.hero_seed import seed_hero_demo
        from app.services.workforce_equity.workforce_seed import seed_workforce_equity

        summary = seed_foundation(session)
        hero_summary = seed_hero_demo(session)
        workforce_summary = seed_workforce_equity(session)
        session.commit()
    except Exception as exc:
        session.rollback()
        print(
            f"Seed failed: {sanitize_database_error(exc, settings.database_url)}",
            file=sys.stderr,
        )
        return 1
    finally:
        session.close()

    org_state = "created" if summary["organization_created"] else "already existed"
    event_state = "created" if summary["audit_event_created"] else "already existed"
    hero_state = "created" if hero_summary["created"] else "already existed"
    wf_state = "created" if workforce_summary["created"] else "already existed"
    print(
        "Foundation, hero demo & workforce seed complete: "
        f"organization={summary['organization_slug']} ({org_state}, id={summary['organization_id']}), "
        f"audit_event={summary['audit_event_id']} ({event_state}), "
        f"hero_demo={hero_state} (interviews={len(hero_summary['interview_ids'])}), "
        f"workforce={wf_state} (employees_added={workforce_summary['employees_created']}, "
        f"funnel_added={workforce_summary['funnel_records_created']})."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
