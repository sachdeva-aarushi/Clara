"""Deterministic tests for Full Workforce Equity & Historical Intelligence."""

from __future__ import annotations

from fastapi.testclient import TestClient


def _upload_and_commit(
    client: TestClient,
    dataset_type: str,
    filename: str,
    csv_bytes: bytes,
) -> dict:
    prev = client.post(
        "/api/workforce/imports/preview",
        data={"dataset_type": dataset_type},
        files={"file": (filename, csv_bytes, "text/csv")},
    )
    assert prev.status_code == 201, prev.text
    data = prev.json()
    comm = client.post(
        f"/api/workforce/imports/{data['id']}/commit",
        json={"column_mapping": data["column_mapping"], "replace_active": True},
    )
    assert comm.status_code == 200, comm.text
    return comm.json()


def test_full_historical_workforce_intelligence_and_guardrails(client: TestClient) -> None:
    # Build 20 employees (10 Women, 10 Men) so min_cohort_size=10 is met at aggregate
    # while smaller subgroups are cleanly suppressed at min_cohort_size=10.
    roster_lines = [
        "employee_id,gender,job_level,department,job_family,location,hire_date,tenure"
    ]
    comp_lines = [
        "employee_id,effective_date,base_salary,bonus,stock_or_equity_compensation,salary_grade,compa_ratio,currency"
    ]
    prog_lines = [
        "employee_id,event_date,previous_job_level,current_job_level,performance_rating,time_in_role,promotion_status,promotion_application_outcome"
    ]

    for i in range(1, 11):
        eid = f"W{i:03d}"
        lvl = "Senior" if i <= 7 else ("Manager" if i <= 9 else "Director")
        loc = "New York" if i <= 5 else "San Francisco"
        roster_lines.append(
            f"{eid},Woman,{lvl},Engineering,Software Engineering,{loc},2022-01-10,3.5"
        )
        # Q1 and Q2 dated compensation records for genuine historical trend
        comp_lines.append(
            f"{eid},2025-02-15,130000,10000,15000,G7,0.94,USD"
        )
        comp_lines.append(
            f"{eid},2025-08-15,135000,12000,16000,G7,0.96,USD"
        )
        promoted = "promoted" if i == 1 else "not_promoted"
        outcome = "approved" if i == 1 else "waitlisted"
        prog_lines.append(
            f"{eid},2025-09-01,Senior,{lvl},Exceeds,2.8,{promoted},{outcome}"
        )

    for i in range(1, 11):
        eid = f"M{i:03d}"
        lvl = "Senior" if i <= 5 else ("Manager" if i <= 8 else "VP")
        loc = "New York" if i <= 5 else "San Francisco"
        roster_lines.append(
            f"{eid},Man,{lvl},Engineering,Software Engineering,{loc},2021-05-10,4.0"
        )
        comp_lines.append(
            f"{eid},2025-02-15,145000,18000,22000,G7,1.03,USD"
        )
        comp_lines.append(
            f"{eid},2025-08-15,152000,20000,25000,G7,1.05,USD"
        )
        promoted = "promoted" if i <= 4 else "not_promoted"
        outcome = "approved" if i <= 4 else "not_applied"
        prog_lines.append(
            f"{eid},2025-09-01,Senior,{lvl},Exceeds,1.9,{promoted},{outcome}"
        )

    _upload_and_commit(client, "roster", "roster.csv", "\n".join(roster_lines).encode("utf-8"))
    _upload_and_commit(client, "compensation", "comp.csv", "\n".join(comp_lines).encode("utf-8"))
    _upload_and_commit(client, "progression", "prog.csv", "\n".join(prog_lines).encode("utf-8"))

    an_res = client.post("/api/workforce/imports/analyze")
    assert an_res.status_code == 200, an_res.text
    assert an_res.json()["joined_employees_count"] == 20

    # Query full intelligence with min_cohort_size=5 to verify broken rung & perf parity
    res = client.post(
        "/api/workforce/full-intelligence",
        json={"min_cohort_size": 5},
    )
    assert res.status_code == 200, res.text
    body = res.json()

    assert body["is_synthetic"] is False
    assert body["kpis"]["total_workforce"] == 20
    assert body["kpis"]["womens_representation_pct"] == 50.0
    assert body["last_successful_import"] is not None
    assert sorted(body["last_successful_import"]["active_datasets"]) == [
        "compensation",
        "progression",
        "roster",
    ]

    # Compensation checks
    comp = body["compensation_intelligence"]
    assert comp["raw_pay_gap_pct"] is not None and comp["raw_pay_gap_pct"] > 0
    assert comp["compa_ratio_available"] is True
    assert comp["equity_comp_available"] is True
    assert len(comp["variable_compensation"]) == 2

    # Pipeline & Broken Rung checks
    stages = {s["stage_key"]: s for s in body["leadership_representation"]["pipeline_stages"]}
    assert stages["senior_ic"]["total_headcount"] == 12
    assert stages["manager"]["total_headcount"] == 5
    br = body["promotion_progression"]["broken_rung"]
    assert br["is_suppressed"] is False
    # 1/7 Women ICs promoted (~14.3%) vs 4/5 Men ICs promoted (80.0%)
    assert br["gap_pp"] is not None and br["gap_pp"] < -50.0

    # Performance-to-Promotion checks
    perf = body["promotion_progression"]["performance_to_promotion"]
    assert len(perf) == 1
    assert perf[0]["performance_rating"] == "Exceeds"
    assert perf[0]["women_rate_pct"] == 10.0
    assert perf[0]["men_rate_pct"] == 40.0

    # Historical Trends checks (2025-Q1 and 2025-Q3 from effective_date 2025-02-15 & 2025-08-15)
    hist = body["historical_trends"]
    assert hist["has_sufficient_history"] is True
    assert hist["period_count"] == 2
    assert hist["limitation_notice"] is None
    assert [pt["period"] for pt in hist["series"]] == ["2025-Q1", "2025-Q3"]

    # Location filter checks
    ny_res = client.post(
        "/api/workforce/full-intelligence",
        json={"location": "New York", "min_cohort_size": 5},
    )
    assert ny_res.status_code == 200
    assert ny_res.json()["kpis"]["total_workforce"] == 10

    # Small cohort suppression check at min_cohort_size=10 on 5v5 filtered scope
    assert ny_res.json()["kpis"]["raw_gender_pay_gap_pct"] is not None
    suppressed_res = client.post(
        "/api/workforce/full-intelligence",
        json={"location": "New York", "min_cohort_size": 10},
    )
    assert suppressed_res.status_code == 200
    assert suppressed_res.json()["kpis"]["raw_gender_pay_gap_pct"] is None
