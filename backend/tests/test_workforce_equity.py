"""Deterministic unit and API tests for Workforce Equity Intelligence."""

from collections.abc import Callable, Generator
from decimal import Decimal
import importlib
from typing import Any

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.audit_event import AuditEvent
from app.models.organization import Organization
from app.models.workforce import HiringFunnelRecord, WorkforceEmployee
from app.services.ai.base import AIProvider
import app.services.ai.factory as ai_factory
from app.services.workforce_equity.workforce_seed import seed_workforce_equity
from tests.conftest import build_test_settings


class WorkforceFakeAIProvider(AIProvider):
    """Deterministic fake AIProvider for testing /api/workforce/explain."""

    provider_name = "groq"
    model_name = "openai/gpt-oss-120b"

    def __init__(self) -> None:
        self.calls: int = 0
        self.prompts: list[tuple[str, str]] = []

    def is_configured(self) -> bool:
        return True

    def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float = 0.2,
        max_tokens: int | None = None,
    ) -> str:
        raise NotImplementedError("Workforce explain uses structured outputs.")

    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        response_model: type[Any],
        *,
        temperature: float = 0.1,
        max_tokens: int | None = None,
    ) -> Any:
        self.calls += 1
        self.prompts.append((system_prompt, user_prompt))
        return response_model.model_validate(
            {
                "summary": (
                    "Descriptive synthetic summary: raw and like-for-like compensation gaps "
                    "and leadership tapering appear in the pre-computed aggregates, with one "
                    "small cohort suppressed below the configured threshold."
                ),
                "key_observations": [
                    "Aggregate metrics reflect synthetic Northstar Technologies records.",
                    "Like-for-like comparisons narrow raw pay differences within matched cells.",
                ],
                "data_limitations": [
                    "Undisclosed demographic records and missing salary rows are excluded from affected denominators.",
                    "Cohorts below min_cohort_size are suppressed to protect small-cell privacy.",
                ],
                "recommended_follow_ups": [
                    "Review level-based promotion criteria and pay-band calibration.",
                ],
            }
        )


def _make_workforce_client(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
    fake_provider: AIProvider | None = None,
    **setting_overrides: object,
) -> Generator[TestClient, None, None]:
    settings = build_test_settings(**setting_overrides)
    application = make_test_app(settings)

    if fake_provider is not None:
        monkeypatch.setattr(ai_factory, "get_ai_provider", lambda *_args, **_kwargs: fake_provider)
        module = importlib.import_module("app.api.v1.endpoints.workforce")
        application.dependency_overrides[module.get_active_ai_provider] = lambda: fake_provider

    with TestClient(application) as test_client:
        yield test_client


def _seed_hand_worked_fixture(db_session: Session) -> Organization:
    """Create a tiny exact-number dataset to verify every deterministic formula."""
    org = Organization(
        name="Northstar Technologies",
        slug="northstar-technologies",
        industry="Enterprise Software",
        is_demo=True,
    )
    db_session.add(org)
    db_session.flush()

    # Hand-worked employees (total=10, reported=9, undisclosed=1 -> coverage=90.0%):
    # - Software Engineering L4:
    #   Men (n=2): total=[100, 120] -> mean=110.0, median=110.0; base=[90, 110] -> mean=100.0, median=100.0
    #   Women (n=2): total=[80, 100] -> mean=90.0, median=90.0; base=[80, 80] -> mean=80.0, median=80.0
    #   Cell L4 Women vs Men: mean_total_gap_pct = (90-110)/110 * 100 = -18.18%, median_total_gap_pct = -18.18%
    # - Software Engineering L5:
    #   Men (n=2): total=[200, 200] -> mean=200.0, median=200.0; base=[160, 160] -> mean=160.0, median=160.0
    #   Women (n=2): total=[180, None] -> comp_sample_count=1 (< min_cohort=2 -> suppressed in L5!), base=[150, 150]
    # - Non-binary / Other (n=1): total=[150] -> suppressed when min_cohort=2
    # - Undisclosed (n=1): demographic_reported=False
    #
    # Raw groups across all employees (min_cohort=2):
    # - Men (n=4): total=[100, 120, 200, 200] -> mean=155.0, median=160.0
    # - Women (n=4, comp_sample_count=3): total=[80, 100, 180] -> mean=120.0, median=100.0
    #   mean_total_gap_amount = 120 - 155 = -35.0
    #   mean_total_gap_pct = (-35 / 155) * 100 = -22.58
    #   pay_ratio_total_mean = 120 / 155 = 0.7742
    #   median_total_gap_amount = 100 - 160 = -60.0
    #   median_total_gap_pct = (-60 / 160) * 100 = -37.5
    rows = [
        ("E1", "Engineering", "Software Engineering", "L4", 4, False, "Men", True, 90, 100, True, True),
        ("E2", "Engineering", "Software Engineering", "L4", 4, False, "Men", True, 110, 120, False, True),
        ("E3", "Engineering", "Software Engineering", "L4", 4, False, "Women", True, 80, 80, False, True),
        ("E4", "Engineering", "Software Engineering", "L4", 4, False, "Women", True, 80, 100, True, False),
        ("E5", "Engineering", "Software Engineering", "L5", 5, False, "Men", True, 160, 200, True, True),
        ("E6", "Engineering", "Software Engineering", "L5", 5, False, "Men", True, 160, 200, False, False),
        ("E7", "Engineering", "Software Engineering", "L5", 5, False, "Women", True, 150, 180, False, True),
        ("E8", "Engineering", "Software Engineering", "L5", 5, False, "Women", True, 150, None, False, True),
        ("E9", "Engineering", "Software Engineering", "L6", 6, True, "Non-binary / Other", True, 210, 250, False, True),
        ("E10", "Engineering", "Software Engineering", "L6", 6, True, None, False, None, None, False, True),
    ]
    for code, dept, jf, lvl, rank, lead, grp, rep, base, comp, prom, ret in rows:
        db_session.add(
            WorkforceEmployee(
                organization_id=org.id,
                snapshot_period="2026-Q4",
                employee_code=code,
                department=dept,
                job_family=jf,
                level=lvl,
                level_rank=rank,
                is_leadership=lead,
                demographic_group=grp,
                demographic_reported=rep,
                base_salary=Decimal(str(base)) if base is not None else None,
                total_compensation=Decimal(str(comp)) if comp is not None else None,
                tenure_years=Decimal("3.00"),
                promoted_in_period=prom,
                retained_in_period=ret,
                is_demo=True,
            )
        )

    # Hand-worked funnel records (min_cohort=2):
    # - Men: applied=4, screen=3, onsite=2, offer=0, hired=0 (tests zero offer denominator!)
    # - Women: applied=3, screen=1 (< min_cohort=2!), onsite=1, offer=1, hired=1
    # - Non-binary / Other: applied=1 (< min_cohort=2 -> whole cohort suppressed)
    # - Undisclosed: applied=1 (excluded from reported cohorts, tracked in coverage)
    funnel_specs = [
        ("F1", "Men", True, True, True, True, False, False),
        ("F2", "Men", True, True, True, True, False, False),
        ("F3", "Men", True, True, True, False, False, False),
        ("F4", "Men", True, True, False, False, False, False),
        ("F5", "Women", True, True, True, True, True, True),
        ("F6", "Women", True, True, False, False, False, False),
        ("F7", "Women", True, True, False, False, False, False),
        ("F8", "Non-binary / Other", True, True, True, False, False, False),
        ("F9", None, False, True, False, False, False, False),
    ]
    for code, grp, rep, app, scr, ons, off, hir in funnel_specs:
        db_session.add(
            HiringFunnelRecord(
                organization_id=org.id,
                snapshot_period="2026-Q4",
                record_code=code,
                department="Engineering",
                job_family="Software Engineering",
                level="L4",
                demographic_group=grp,
                demographic_reported=rep,
                stage_applied=app,
                stage_screen=scr,
                stage_onsite=ons,
                stage_offer=off,
                stage_hired=hir,
                is_demo=True,
            )
        )
    db_session.commit()
    return org


def test_hand_worked_pay_gap_denominators_missing_values_and_suppression(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
    db_session: Session,
) -> None:
    _seed_hand_worked_fixture(db_session)

    for test_client in _make_workforce_client(make_test_app, monkeypatch):
        resp = test_client.post(
            "/api/workforce/pay-gap",
            json={"period": "2026-Q4", "min_cohort_size": 2},
        )
        assert resp.status_code == 200
        body = resp.json()

        assert body["is_synthetic"] is True
        assert "descriptive" in body["descriptive_disclaimer"].lower()
        assert body["reference_group"] == "Men"
        assert body["min_cohort_size"] == 2

        cov = body["data_coverage"]
        assert cov["total_records"] == 10
        assert cov["reported_count"] == 9
        assert cov["undisclosed_count"] == 1
        assert cov["coverage_pct"] == 90.0
        assert cov["missing_compensation_count"] == 2  # E8 (total None) + E10 (both None)

        groups = {g["demographic_group"]: g for g in body["raw_groups"]}
        men = groups["Men"]
        assert men["headcount"] == 4
        assert men["comp_sample_count"] == 4
        assert men["mean_total_compensation"] == 155.0
        assert men["median_total_compensation"] == 160.0
        assert men["is_suppressed"] is False

        women = groups["Women"]
        assert women["headcount"] == 4
        assert women["base_sample_count"] == 4
        assert women["comp_sample_count"] == 3  # E8 excluded from total_compensation denominator
        assert women["is_suppressed"] is False
        assert women["mean_total_compensation"] == 120.0
        assert women["median_total_compensation"] == 100.0
        assert women["mean_total_gap_amount"] == -35.0
        assert women["mean_total_gap_pct"] == -22.58
        assert women["pay_ratio_total_mean"] == 0.7742
        assert women["median_total_gap_amount"] == -60.0
        assert women["median_total_gap_pct"] == -37.5

        nb = groups["Non-binary / Other"]
        assert nb["headcount"] == 1
        assert nb["is_suppressed"] is True
        assert nb["small_cohort_warning"] is True
        assert nb["mean_total_compensation"] is None
        assert nb["mean_total_gap_pct"] is None

        # Like-for-like: L4 is eligible (Men n=2, Women n=2), L5 Women comp_sample_count=1 (<2 -> suppressed)
        cells = {(c["job_family"], c["level"]): c for c in body["like_for_like_cells"]}
        l4_groups = {g["demographic_group"]: g for g in cells[("Software Engineering", "L4")]["groups"]}
        assert l4_groups["Women"]["is_suppressed"] is False
        assert l4_groups["Women"]["mean_total_gap_pct"] == -18.18
        assert l4_groups["Women"]["median_total_gap_pct"] == -18.18

        l5_groups = {g["demographic_group"]: g for g in cells[("Software Engineering", "L5")]["groups"]}
        assert l5_groups["Women"]["comp_sample_count"] == 1
        assert l5_groups["Women"]["is_suppressed"] is True
        assert l5_groups["Women"]["mean_total_gap_pct"] is None

        weighted = {w["demographic_group"]: w for w in body["weighted_like_for_like_gaps"]}
        assert weighted["Women"]["eligible_cell_count"] == 1
        assert weighted["Women"]["suppressed_cell_count"] == 1
        assert weighted["Women"]["eligible_headcount"] == 2
        assert weighted["Women"]["weighted_mean_total_gap_pct"] == -18.18


def test_hand_worked_representation_zero_denominators_and_empty_filters(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
    db_session: Session,
) -> None:
    _seed_hand_worked_fixture(db_session)

    for test_client in _make_workforce_client(make_test_app, monkeypatch):
        resp = test_client.post(
            "/api/workforce/representation",
            json={"period": "2026-Q4", "min_cohort_size": 2},
        )
        assert resp.status_code == 200
        body = resp.json()

        # Leadership (L6): E9 (Non-binary) + E10 (Undisclosed) -> 2/10 = 20.0%
        lead = body["leadership_summary"]
        assert lead["total_leadership_headcount"] == 2
        assert lead["reported_leadership_headcount"] == 1
        assert lead["undisclosed_leadership_count"] == 1
        assert lead["leadership_share_of_workforce_pct"] == 20.0

        # Progression & retention: Men 2/4 promoted (50%), 3/4 retained (75%)
        prog = {p["demographic_group"]: p for p in body["progression_and_retention"]}
        assert prog["Men"]["promotion_rate_pct"] == 50.0
        assert prog["Men"]["retention_rate_pct"] == 75.0
        assert prog["Women"]["promotion_rate_pct"] == 25.0
        assert prog["Women"]["retention_rate_pct"] == 75.0
        assert prog["Non-binary / Other"]["is_suppressed"] is True
        assert prog["Non-binary / Other"]["promotion_rate_pct"] is None

        # Funnel zero-denominator & downstream small-cell guards
        funnel = {f["demographic_group"]: f for f in body["hiring_funnel"]}
        men_f = funnel["Men"]
        assert men_f["applied_count"] == 4
        assert men_f["offer_count"] == 0
        assert men_f["applied_to_screen_pct"] == 75.0  # 3/4
        assert men_f["screen_to_onsite_pct"] == 66.67  # 2/3
        assert men_f["onsite_to_offer_pct"] == 0.0    # 0/2
        assert men_f["offer_to_hired_pct"] is None    # offer_count=0 < min_cohort=2 and zero denominator!
        assert men_f["applied_to_hired_pct"] == 0.0

        women_f = funnel["Women"]
        assert women_f["applied_count"] == 3
        assert women_f["screen_count"] == 1  # < min_cohort=2!
        assert women_f["applied_to_screen_pct"] == 33.33
        assert women_f["screen_to_onsite_pct"] is None  # denominator=1 < min_cohort=2!

        nb_f = funnel["Non-binary / Other"]
        assert nb_f["applied_count"] == 1
        assert nb_f["is_suppressed"] is True
        assert nb_f["applied_to_screen_pct"] is None

        # Non-matching filter returns clean empty coverage with 0.0%
        empty_resp = test_client.post(
            "/api/workforce/representation",
            json={"department": "Nonexistent Department"},
        )
        assert empty_resp.status_code == 200
        assert empty_resp.json()["employee_coverage"]["total_records"] == 0
        assert empty_resp.json()["employee_coverage"]["coverage_pct"] == 0.0
        assert empty_resp.json()["hiring_funnel"] == []


def test_workforce_seed_idempotency_default_min_cohort_and_explain_guardrails(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
    db_session: Session,
) -> None:
    first = seed_workforce_equity(db_session)
    db_session.commit()
    assert first["employees_created"] == 180
    assert first["funnel_records_created"] == 180
    assert first["created"] is True

    second = seed_workforce_equity(db_session)
    db_session.commit()
    assert second["employees_created"] == 0
    assert second["funnel_records_created"] == 0
    assert second["created"] is False

    assert db_session.scalar(select(func.count()).select_from(WorkforceEmployee)) == 180
    assert db_session.scalar(select(func.count()).select_from(HiringFunnelRecord)) == 180

    # Without GROQ_API_KEY, /explain returns 503 CONFIGURATION_ERROR while /pay-gap still works
    for test_client in _make_workforce_client(make_test_app, monkeypatch, groq_api_key=""):
        pay_resp = test_client.post("/api/workforce/pay-gap", json={})
        assert pay_resp.status_code == 200
        pay_body = pay_resp.json()
        assert pay_body["min_cohort_size"] == 10
        assert pay_body["data_coverage"]["total_records"] == 180
        assert pay_body["data_coverage"]["coverage_pct"] == 93.33
        assert pay_body["data_coverage"]["missing_compensation_count"] == 2
        groups = {g["demographic_group"]: g for g in pay_body["raw_groups"]}
        assert groups["Non-binary / Other"]["is_suppressed"] is True
        assert groups["Non-binary / Other"]["headcount"] == 6

        # Lowering min_cohort_size to 5 lifts suppression cleanly
        relaxed = test_client.post("/api/workforce/pay-gap", json={"min_cohort_size": 5}).json()
        relaxed_groups = {g["demographic_group"]: g for g in relaxed["raw_groups"]}
        assert relaxed_groups["Non-binary / Other"]["is_suppressed"] is False
        assert relaxed_groups["Non-binary / Other"]["mean_total_compensation"] is not None

        explain_err = test_client.post("/api/workforce/explain", json={})
        assert explain_err.status_code == 503
        assert explain_err.json()["error"]["code"] == "CONFIGURATION_ERROR"

    fake = WorkforceFakeAIProvider()
    for test_client in _make_workforce_client(make_test_app, monkeypatch, fake_provider=fake):
        explain_ok = test_client.post("/api/workforce/explain", json={})
        assert explain_ok.status_code == 200
        explain_body = explain_ok.json()
        assert explain_body["is_synthetic"] is True
        assert explain_body["ai_provider"] == "groq"
        assert fake.calls == 1

        # Verify zero raw employee identifiers leaked into the Groq prompt
        _sys, user_prompt = fake.prompts[0]
        assert "NS-EMP-" not in user_prompt
        assert "NS-FUN-" not in user_prompt

        explain_events = db_session.scalars(
            select(AuditEvent).where(AuditEvent.entity_type == "workforce_analytics")
        ).all()
        assert len(explain_events) == 1
        assert explain_events[0].action == "explained"


def test_workforce_intelligence_base_bonus_dimensions_and_findings(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
    db_session: Session,
) -> None:
    seed_workforce_equity(db_session)
    db_session.commit()

    for test_client in _make_workforce_client(make_test_app, monkeypatch):
        resp = test_client.post("/api/workforce/intelligence", json={})
        assert resp.status_code == 200
        body = resp.json()

        assert body["is_synthetic"] is True
        assert body["min_cohort_size"] == 10

        bonus_map = {item["demographic_group"]: item for item in body["base_vs_bonus"]}
        assert bonus_map["Men"]["is_suppressed"] is False
        assert bonus_map["Men"]["mean_bonus"] is not None
        assert bonus_map["Women"]["is_suppressed"] is False
        assert bonus_map["Non-binary / Other"]["is_suppressed"] is True
        assert bonus_map["Non-binary / Other"]["mean_bonus"] is None

        depts = {d["dimension_value"]: d for d in body["department_representation"]}
        assert "Engineering" in depts
        assert depts["Engineering"]["total_headcount"] > 0

        families = {f["dimension_value"]: f for f in body["job_family_representation"]}
        assert "Software Engineering" in families

        tiers = {t["tier_key"]: t for t in body["management_vs_executive"]}
        assert "individual_contributor" in tiers
        assert "management" in tiers
        assert "executive" in tiers

        assert len(body["findings"]) >= 1
        for finding in body["findings"]:
            assert finding["sample_size"] >= 1
            assert len(finding["evidence"]) >= 1
            assert finding["affected_cohort"]
            assert finding["recommended_investigation"]
