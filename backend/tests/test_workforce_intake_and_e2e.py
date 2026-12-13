"""End-to-end tests for unified workforce CSV intake, validation, role export, and resume persistence."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.organization import Organization
from app.models.role import Role


def test_workforce_three_csv_intake_validation_join_and_analyze(client: TestClient) -> None:
    # 1. Invalid empty CSV rejected
    bad_res = client.post(
        "/api/workforce/imports/preview",
        data={"dataset_type": "roster"},
        files={"file": ("empty.csv", b"", "text/csv")},
    )
    assert bad_res.status_code in (400, 422)

    # 2. Duplicate employee_id in roster flagged & blocked on commit
    dup_csv = (
        "emp_id,gender,job_level,department\n"
        "E100,Woman,Senior,Engineering\n"
        "E100,Man,Senior,Engineering\n"
    ).encode("utf-8")
    dup_prev = client.post(
        "/api/workforce/imports/preview",
        data={"dataset_type": "roster"},
        files={"file": ("dup_roster.csv", dup_csv, "text/csv")},
    )
    assert dup_prev.status_code == 201
    dup_data = dup_prev.json()
    assert dup_data["validation_summary"]["duplicate_employee_ids"] == ["E100"]

    dup_commit = client.post(
        f"/api/workforce/imports/{dup_data['id']}/commit",
        json={"column_mapping": dup_data["column_mapping"], "replace_active": True},
    )
    assert dup_commit.status_code in (400, 422)

    # Clean up invalid preview
    del_res = client.delete(f"/api/workforce/imports/{dup_data['id']}")
    assert del_res.status_code == 200

    # 3. Valid custom-column Roster CSV (12 rows to satisfy cohort threshold)
    roster_lines = ["emp_id,gender,job_level,department,job_family,hire_date,tenure,employment_status"]
    comp_lines = ["emp_id,pay_period,annual_base,bonus,equity,currency"]
    prog_lines = ["emp_id,event_date,previous_job_level,current_job_level,promotion_status,exit_date"]

    for i in range(1, 13):
        eid = f"EMP-{900 + i}"
        gender = "Woman" if i % 2 == 0 else "Man"
        level = "Director" if i <= 2 else "Senior"
        base = 140000 if gender == "Man" else 132000
        promo = "Promoted" if i % 3 == 0 else "None"
        roster_lines.append(f"{eid},{gender},{level},Engineering,Software,2021-03-15,3.5,Active")
        comp_lines.append(f"{eid},2026-Q1,{base},10000,15000,USD")
        prog_lines.append(f"{eid},2026-01-10,Mid,{level},{promo},")

    # Add an unmatched ID in compensation to verify cross-file detection
    comp_lines.append("EMP-UNMATCHED,2026-Q1,120000,5000,0,EUR")

    r_prev = client.post(
        "/api/workforce/imports/preview",
        data={"dataset_type": "roster"},
        files={"file": ("roster.csv", "\n".join(roster_lines).encode("utf-8"), "text/csv")},
    )
    assert r_prev.status_code == 201
    r_id = r_prev.json()["id"]
    r_map = r_prev.json()["column_mapping"]
    assert r_map["employee_id"] == "emp_id"

    r_commit = client.post(
        f"/api/workforce/imports/{r_id}/commit",
        json={"column_mapping": r_map, "replace_active": True},
    )
    assert r_commit.status_code == 200
    assert r_commit.json()["is_active"] is True

    c_prev = client.post(
        "/api/workforce/imports/preview",
        data={"dataset_type": "compensation"},
        files={"file": ("comp.csv", "\n".join(comp_lines).encode("utf-8"), "text/csv")},
    )
    assert c_prev.status_code == 201
    c_data = c_prev.json()
    assert "EMP-UNMATCHED" in c_data["validation_summary"]["unmatched_employee_ids"]
    assert c_data["validation_summary"]["inconsistent_currencies"] == ["EUR", "USD"]

    c_commit = client.post(
        f"/api/workforce/imports/{c_data['id']}/commit",
        json={"column_mapping": c_data["column_mapping"], "replace_active": True},
    )
    assert c_commit.status_code == 200

    p_prev = client.post(
        "/api/workforce/imports/preview",
        data={"dataset_type": "progression"},
        files={"file": ("prog.csv", "\n".join(prog_lines).encode("utf-8"), "text/csv")},
    )
    assert p_prev.status_code == 201
    p_commit = client.post(
        f"/api/workforce/imports/{p_prev.json()['id']}/commit",
        json={"column_mapping": p_prev.json()["column_mapping"], "replace_active": True},
    )
    assert p_commit.status_code == 200

    # 4. Run Analyse Workforce Data -> joins by employee_id
    analyze_res = client.post("/api/workforce/imports/analyze")
    assert analyze_res.status_code == 200
    a_data = analyze_res.json()
    assert a_data["joined_employees_count"] == 12
    assert "EMP-UNMATCHED" in a_data["unmatched_compensation_ids"]

    # 5. Overview includes workforce_summary
    ov_res = client.get("/api/overview")
    assert ov_res.status_code == 200
    ov_json = ov_res.json()
    assert "workforce_summary" in ov_json
    assert ov_json["workforce_summary"]["active_datasets_count"] >= 3


def test_role_export_pdf_and_docx_and_archive(client: TestClient, db_session: Session) -> None:
    org = Organization(name="Northstar Test", slug="northstar-test")
    db_session.add(org)
    db_session.flush()

    role = Role(
        organization_id=org.id,
        title="Staff Platform Engineer",
        role_family="Engineering",
        seniority="Staff",
        original_description="Original JD text.",
        revised_description="Improved inclusive JD text.",
        extracted_data={},
        competencies=[],
        rubric={"version": 1, "summary": "Rubric", "criteria": [{"competency_name": "System Design", "question_prompt": "Design a distributed queue."}]},
        rubric_version=1,
        status="approved",
        ai_provider="groq",
        ai_model="openai/gpt-oss-120b",
    )
    db_session.add(role)
    db_session.commit()

    pdf_res = client.get(f"/api/roles/{role.id}/export?format=pdf")
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content.startswith(b"%PDF")

    docx_res = client.get(f"/api/roles/{role.id}/export?format=docx")
    assert docx_res.status_code == 200
    assert "wordprocessingml" in docx_res.headers["content-type"]

    arch_res = client.post(f"/api/roles/{role.id}/archive")
    assert arch_res.status_code == 200
    assert arch_res.json()["status"] == "archived"

    missing_res = client.get(f"/api/roles/{uuid.uuid4()}/export?format=pdf")
    assert missing_res.status_code == 404
