"""Tests for the Hiring Operations Overview API endpoint."""

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.seed.run import seed_foundation
from app.services.evaluation_integrity.hero_seed import seed_hero_demo
from app.services.workforce_equity.workforce_seed import seed_workforce_equity


def test_overview_empty_database_returns_clean_zeros(client: TestClient) -> None:
    response = client.get("/api/overview")
    assert response.status_code == 200
    payload = response.json()

    assert payload["kpis"] == {
        "active_requisitions": 0,
        "open_positions": 0,
        "total_candidates": 0,
        "scheduled_interviews": 0,
        "completed_interviews": 0,
        "open_integrity_findings": 0,
    }
    assert payload["active_recruitment"] == []
    assert payload["candidate_activity"] == []
    assert payload["interviews"] == []
    assert payload["integrity_monitoring"] == []
    assert payload["recent_activity"] == []
    assert payload["aggregate_composition"]["total_funnel_records"] == 0


def test_overview_seeded_data_and_demographic_separation(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_foundation(db_session)
    seed_hero_demo(db_session)
    seed_workforce_equity(db_session)
    db_session.commit()

    response = client.get("/api/overview")
    assert response.status_code == 200
    payload = response.json()

    assert payload["organization_name"] == "Northstar Technologies"
    assert payload["is_demo"] is True
    assert payload["kpis"] == {
        "active_requisitions": 1,
        "open_positions": 1,
        "total_candidates": 2,
        "scheduled_interviews": 2,
        "completed_interviews": 0,
        "open_integrity_findings": 0,
    }

    assert len(payload["active_recruitment"]) == 1
    req = payload["active_recruitment"][0]
    assert req["position"] == "Senior Software Engineer"
    assert req["department"] == "Engineering"
    assert req["candidates_count"] == 2
    assert req["stage"] == "Interviews Scheduled"

    assert len(payload["candidate_activity"]) == 2
    for candidate in payload["candidate_activity"]:
        assert "demographic_group" not in candidate
        assert "demographic_reported" not in candidate

    assert len(payload["interviews"]) == 2
    assert all(item["action_href"] == "/evaluation-integrity" for item in payload["interviews"])
    assert len(payload["recent_activity"]) >= 1

    agg = payload["aggregate_composition"]
    assert agg["total_funnel_records"] == 180
    assert agg["min_cohort_size"] == 10
    assert len(agg["funnel_stages"]) == 5
    assert agg["funnel_stages"][0]["label"] == "Applied"
    assert agg["funnel_stages"][0]["count"] == 168
    assert any(g["suppressed"] and g["count"] is None for g in agg["demographic_groups"])

    # Department filter isolates Engineering vs Product
    product_resp = client.get("/api/overview?department=Product")
    assert product_resp.status_code == 200
    product_payload = product_resp.json()
    assert product_payload["kpis"]["active_requisitions"] == 0
    assert product_payload["kpis"]["total_candidates"] == 0
    assert product_payload["aggregate_composition"]["total_funnel_records"] > 0
    assert product_payload["aggregate_composition"]["total_funnel_records"] < 180
