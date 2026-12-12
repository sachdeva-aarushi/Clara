"""Tests for idempotent Northstar Technologies foundation seeding."""

from pytest import MonkeyPatch
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.audit_event import AuditEvent
from app.models.candidate import Candidate
from app.models.evaluation import Evaluation
from app.models.evaluation_comparison import EvaluationComparison
from app.models.interview import Interview
from app.models.organization import Organization
from app.models.role import Role
from app.models.workforce import HiringFunnelRecord, WorkforceEmployee
from app.seed import run as seed_run
from app.services.evaluation_integrity.hero_seed import seed_hero_demo
from app.services.workforce_equity.workforce_seed import seed_workforce_equity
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


def test_full_seed_pipeline_is_idempotent(db_session: Session) -> None:
    """Running foundation + hero + workforce seeds twice produces stable non-duplicated counts."""
    seed_run.seed_foundation(db_session)
    hero_first = seed_hero_demo(db_session)
    wf_first = seed_workforce_equity(db_session)
    db_session.commit()

    assert hero_first["created"] is True
    assert wf_first["created"] is True

    seed_run.seed_foundation(db_session)
    hero_second = seed_hero_demo(db_session)
    wf_second = seed_workforce_equity(db_session)
    db_session.commit()

    assert hero_second["created"] is False
    assert hero_second["role"].id == hero_first["role"].id
    assert hero_second["interview_ids"] == hero_first["interview_ids"]
    assert wf_second["created"] is False
    assert wf_second["employees_created"] == 0
    assert wf_second["funnel_records_created"] == 0

    assert db_session.scalar(select(func.count()).select_from(Organization)) == 1
    assert db_session.scalar(select(func.count()).select_from(Role)) == 1
    assert db_session.scalar(select(func.count()).select_from(Candidate)) == 2
    assert db_session.scalar(select(func.count()).select_from(Interview)) == 2
    assert db_session.scalar(select(func.count()).select_from(Evaluation)) == 2
    assert db_session.scalar(select(func.count()).select_from(EvaluationComparison)) == 0
    assert db_session.scalar(select(func.count()).select_from(WorkforceEmployee)) == 180
    assert db_session.scalar(select(func.count()).select_from(HiringFunnelRecord)) == 180
