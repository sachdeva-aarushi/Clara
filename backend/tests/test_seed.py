"""Tests for idempotent Northstar Technologies foundation seeding."""

from pytest import MonkeyPatch
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.audit_event import AuditEvent
from app.models.organization import Organization
from app.seed import run as seed_run
from tests.conftest import build_test_settings


def test_seed_foundation_is_idempotent(db_session: Session) -> None:
    """Running seed_foundation multiple times creates exactly one org and one baseline audit event."""
    first = seed_run.seed_foundation(db_session)
    db_session.commit()

    assert first["organization_slug"] == "northstar-technologies"
    assert first["organization_created"] is True
    assert first["audit_event_created"] is True

    second = seed_run.seed_foundation(db_session)
    db_session.commit()

    assert second["organization_id"] == first["organization_id"]
    assert second["audit_event_id"] == first["audit_event_id"]
    assert second["organization_created"] is False
    assert second["audit_event_created"] is False

    org_count = db_session.scalar(select(func.count()).select_from(Organization))
    event_count = db_session.scalar(select(func.count()).select_from(AuditEvent))
    assert org_count == 1
    assert event_count == 1

    org = db_session.scalar(
        select(Organization).where(Organization.slug == "northstar-technologies")
    )
    assert org is not None
    assert org.name == "Northstar Technologies"
    assert org.industry == "Enterprise Software"
    assert org.is_demo is True

    event = db_session.scalar(select(AuditEvent))
    assert event is not None
    assert event.organization_id == org.id
    assert event.actor == "system:seed"
    assert event.entity_type == "organization"
    assert event.entity_id == str(org.id)
    assert event.action == "seeded"
    assert event.details["organization_slug"] == "northstar-technologies"


def test_seed_cli_main_aborts_cleanly_when_db_unconfigured(
    monkeypatch: MonkeyPatch,
) -> None:
    """CLI seed entrypoint returns non-zero without crashing when DATABASE_URL is missing."""
    monkeypatch.setattr(
        seed_run,
        "get_settings",
        lambda: build_test_settings(database_url=""),
    )
    assert seed_run.main() == 1
