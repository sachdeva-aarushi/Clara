"""Tests for Stage 1 Role Integrity: schemas, span verification, Groq adapter, and persistence."""

from collections.abc import Callable, Generator
import uuid

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import Session

from app.api.v1.endpoints.roles import get_active_ai_provider
from app.core.exceptions import AIProviderError
from app.schemas.role_integrity import (
    LLMAmbiguousPhrase,
    LLMCompetencyMapping,
    LLMExtractedRequirement,
    LLMExtractedResponsibility,
    LLMExtractedSkill,
    LLMRoleAuditFinding,
    LLMRubricCriterion,
    LLMScoringAnchors,
    LLMSeniorityAssessment,
    RoleAuditLLMOutput,
)
from app.services.ai.base import AIProvider
from app.services.ai.groq_provider import _enforce_strict_object_schema
from tests.conftest import build_test_settings

SAMPLE_JD = (
    "Northstar Technologies is hiring a Senior Software Engineer to build backend APIs "
    "and reliable data workflows.\n\n"
    "Responsibilities:\n"
    "- Design and maintain Python and PostgreSQL services for enterprise HR workflows.\n"
    "- Partner with product managers and designers to ship testable features.\n\n"
    "Requirements:\n"
    "- Must be a rockstar self-starter who thrives in fast-paced ambiguity.\n"
    "- 10+ years of production Kubernetes and distributed systems architecture experience.\n"
    "- Strong communication skills required.\n"
    "- Strong communication skills across cross-functional teams.\n\n"
    "Preferred:\n"
    "- Experience with FastAPI and SQLAlchemy 2.0.\n"
)


def _build_valid_llm_output(
    *,
    finding_excerpt: str = "Must be a rockstar self-starter who thrives in fast-paced ambiguity.",
    requirement_excerpt: str = "10+ years of production Kubernetes and distributed systems architecture experience.",
) -> RoleAuditLLMOutput:
    return RoleAuditLLMOutput(
        updated_role_title="Senior Software Engineer",
        updated_seniority="Senior (L5)",
        responsibilities=[
            LLMExtractedResponsibility(
                text="Design and maintain Python and PostgreSQL backend services.",
                excerpt="Design and maintain Python and PostgreSQL services for enterprise HR workflows.",
            )
        ],
        requirements=[
            LLMExtractedRequirement(
                text="10+ years of production Kubernetes and distributed systems architecture experience.",
                classification="essential",
                justification_note="Stated as essential but timeframe may exceed core role needs.",
                excerpt=requirement_excerpt,
            ),
            LLMExtractedRequirement(
                text="Experience with FastAPI and SQLAlchemy 2.0.",
                classification="preferred",
                justification_note="Directly supports backend stack maintenance.",
                excerpt="Experience with FastAPI and SQLAlchemy 2.0.",
            ),
        ],
        skills=[
            LLMExtractedSkill(
                name="Python",
                category="technical",
                classification="essential",
                excerpt="Python and PostgreSQL services",
            ),
            LLMExtractedSkill(
                name="PostgreSQL",
                category="technical",
                classification="essential",
                excerpt="Python and PostgreSQL services",
            ),
        ],
        ambiguous_wording=[
            LLMAmbiguousPhrase(
                phrase="rockstar self-starter",
                reason="Subjective personality label with no observable evaluation standard.",
                suggested_clarification="Independently scopes, builds, and documents backend services.",
                excerpt="rockstar self-starter",
            )
        ],
        seniority_assessment=LLMSeniorityAssessment(
            stated_seniority="Senior (L5)",
            observed_signals=["10+ years of production Kubernetes", "Design and maintain Python"],
            alignment="inflated",
            summary="10+ years requirement exceeds typical Senior (L5) scope.",
        ),
        findings=[
            LLMRoleAuditFinding(
                category="vague",
                severity="high",
                excerpt=finding_excerpt,
                rationale="Uses subjective jargon ('rockstar', 'thrives in fast-paced ambiguity') instead of measurable criteria.",
                suggested_revision="Independently scopes and delivers backend services with clear documentation.",
            ),
            LLMRoleAuditFinding(
                category="inflated",
                severity="high",
                excerpt="10+ years of production Kubernetes and distributed systems architecture experience.",
                rationale="10+ years requirement for Kubernetes exceeds industry maturity and Senior L5 expectations.",
                suggested_revision="Demonstrated experience operating containerized backend services in production.",
            ),
            LLMRoleAuditFinding(
                category="duplicated",
                severity="low",
                excerpt="Strong communication skills required.",
                rationale="Communication expectation is repeated in consecutive bullet points.",
                suggested_revision="Clearly documents technical decisions and collaborates across product and engineering.",
            ),
        ],
        competencies=[
            LLMCompetencyMapping(
                key="backend_architecture",
                name="Backend Service Architecture",
                description="Designs maintainable APIs and relational schemas.",
                mapped_requirements=["Design and maintain Python and PostgreSQL services"],
                observable_signals=["Explains schema trade-offs and error handling clearly."],
            )
        ],
        rubric_summary="Structured rubric grounded in backend engineering and cross-functional clarity.",
        rubric_criteria=[
            LLMRubricCriterion(
                competency_key="backend_architecture",
                competency_name="Backend Service Architecture",
                question_prompt="Walk through a backend API and database schema you designed and evolved.",
                linked_requirements=["Design and maintain Python and PostgreSQL services"],
                scoring_anchors=LLMScoringAnchors(
                    level_1_below_bar="Cannot explain data model choices or failure modes.",
                    level_2_developing="Describes basic CRUD endpoints with limited trade-off awareness.",
                    level_3_meets_bar="Demonstrates clear relational modeling, validation, and testing.",
                    level_4_exceeds_bar="Articulates migration safety, observability, and long-term maintainability.",
                ),
            )
        ],
        revised_description=(
            "Northstar Technologies is hiring a Senior Software Engineer.\n\n"
            "Essential Qualifications:\n"
            "- Proven experience designing and maintaining Python and PostgreSQL backend services.\n"
            "- Demonstrated experience operating containerized services in production.\n"
            "- Documents technical decisions clearly across product and design partners.\n\n"
            "Preferred Qualifications:\n"
            "- Experience with FastAPI and SQLAlchemy 2.0."
        ),
    )


class FakeAIProvider(AIProvider):
    """Deterministic test fake implementing AIProvider without external network calls."""

    provider_name = "groq"
    model_name = "openai/gpt-oss-120b"

    def __init__(
        self,
        output: RoleAuditLLMOutput | None = None,
        error: Exception | None = None,
        outputs: list[RoleAuditLLMOutput] | None = None,
    ) -> None:
        self._output = output or _build_valid_llm_output()
        self._outputs = list(outputs) if outputs else None
        self._error = error
        self.calls: int = 0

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
        raise NotImplementedError("Not used in Stage 1 tests")

    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        response_model: type[RoleAuditLLMOutput],
        *,
        temperature: float = 0.1,
        max_tokens: int | None = None,
    ) -> RoleAuditLLMOutput:
        self.calls += 1
        if self._error is not None:
            raise self._error
        chosen = (
            self._outputs[min(self.calls - 1, len(self._outputs) - 1)]
            if self._outputs
            else self._output
        )
        return response_model.model_validate(chosen.model_dump())


def _make_role_client(
    make_test_app: Callable[..., FastAPI],
    fake_provider: AIProvider | None = None,
    **setting_overrides: object,
) -> Generator[TestClient, None, None]:
    settings = build_test_settings(**setting_overrides)
    application = make_test_app(settings)
    if fake_provider is not None:
        application.dependency_overrides[get_active_ai_provider] = lambda: fake_provider
    with TestClient(application) as test_client:
        yield test_client


def test_groq_strict_schema_helper_covers_all_nested_objects() -> None:
    raw_schema = RoleAuditLLMOutput.model_json_schema()
    strict_schema = _enforce_strict_object_schema(raw_schema)

    def _assert_strict(node: object) -> None:
        if isinstance(node, dict):
            if node.get("type") == "object":
                assert node.get("additionalProperties") is False
                props = node.get("properties", {})
                assert set(node.get("required", [])) == set(props.keys())
            for key, value in node.items():
                if key != "properties":
                    assert "default" not in node
                _assert_strict(value)
        elif isinstance(node, list):
            for item in node:
                _assert_strict(item)

    _assert_strict(strict_schema)


def test_audit_role_json_persists_verified_spans_and_supports_listing_and_detail(
    make_test_app: Callable[..., FastAPI],
) -> None:
    fake = FakeAIProvider()
    for test_client in _make_role_client(make_test_app, fake):
        response = test_client.post(
            "/api/roles/audit",
            json={
                "title": "Engineering Generalist",
                "role_family": "Engineering",
                "seniority": "Principal (L7)",
                "job_description": SAMPLE_JD,
            },
        )
        assert response.status_code == 201
        assert fake.calls == 1

        payload = response.json()
        role_id = payload["id"]
        assert payload["title"] == "Senior Software Engineer"
        assert payload["seniority"] == "Senior (L5)"
        assert payload["status"] == "draft_audited"
        assert payload["rubric_version"] == 1
        assert payload["ai_provider"] == "groq"
        assert payload["ai_model"] == "openai/gpt-oss-120b"
        assert payload["original_description"] == SAMPLE_JD.strip()
        assert "Essential Qualifications" in payload["revised_description"]
        assert len(payload["findings"]) == 3

        original = payload["original_description"]
        for finding in payload["findings"]:
            start = finding["char_start"]
            end = finding["char_end"]
            assert original[start:end] == finding["excerpt"]
            assert finding["source_type"] == "job_description"
            assert finding["source_record_id"] == role_id
            assert finding["review_status"] == "open"

        for req in payload["extracted_data"]["requirements"]:
            assert original[req["char_start"]:req["char_end"]] == req["excerpt"]

        list_resp = test_client.get("/api/roles")
        assert list_resp.status_code == 200
        assert list_resp.json()["total"] == 1
        assert list_resp.json()["items"][0]["id"] == role_id

        detail_resp = test_client.get(f"/api/roles/{role_id}")
        assert detail_resp.status_code == 200
        assert detail_resp.json()["id"] == role_id
        assert detail_resp.json()["title"] == "Senior Software Engineer"
        assert detail_resp.json()["seniority"] == "Senior (L5)"
        assert len(detail_resp.json()["audit_events"]) == 1
        assert detail_resp.json()["audit_events"][0]["action"] == "audited"


def test_audit_role_supports_txt_upload_and_rejects_invalid_uploads(
    make_test_app: Callable[..., FastAPI],
) -> None:
    fake = FakeAIProvider()
    for test_client in _make_role_client(make_test_app, fake, max_upload_mb=1):
        ok_resp = test_client.post(
            "/api/roles/audit",
            data={
                "title": "Senior Software Engineer",
                "role_family": "Engineering",
                "seniority": "Senior (L5)",
            },
            files={"file": ("role_jd.txt", SAMPLE_JD.encode("utf-8"), "text/plain")},
        )
        assert ok_resp.status_code == 201
        assert ok_resp.json()["title"] == "Senior Software Engineer"

        bad_ext = test_client.post(
            "/api/roles/audit",
            data={
                "title": "Senior Software Engineer",
                "role_family": "Engineering",
                "seniority": "Senior (L5)",
            },
            files={"file": ("role_jd.pdf", b"%PDF-1.4 binary", "application/pdf")},
        )
        assert bad_ext.status_code == 400
        assert bad_ext.json()["error"]["code"] == "VALIDATION_ERROR"

        bad_utf8 = test_client.post(
            "/api/roles/audit",
            data={
                "title": "Senior Software Engineer",
                "role_family": "Engineering",
                "seniority": "Senior (L5)",
            },
            files={"file": ("broken.txt", b"\xff\xfe\x00\x80", "text/plain")},
        )
        assert bad_utf8.status_code == 400
        assert bad_utf8.json()["error"]["code"] == "VALIDATION_ERROR"

        oversized = test_client.post(
            "/api/roles/audit",
            data={
                "title": "Senior Software Engineer",
                "role_family": "Engineering",
                "seniority": "Senior (L5)",
            },
            files={"file": ("huge.txt", b"a" * (1024 * 1024 + 10), "text/plain")},
        )
        assert oversized.status_code == 400
        assert oversized.json()["error"]["code"] == "VALIDATION_ERROR"

        empty_upload = test_client.post(
            "/api/roles/audit",
            data={
                "title": "Senior Software Engineer",
                "role_family": "Engineering",
                "seniority": "Senior (L5)",
            },
            files={"file": ("empty.txt", b"   \n\t  ", "text/plain")},
        )
        assert empty_upload.status_code == 400
        assert empty_upload.json()["error"]["code"] == "VALIDATION_ERROR"

        null_bytes_upload = test_client.post(
            "/api/roles/audit",
            data={
                "title": "Senior Software Engineer",
                "role_family": "Engineering",
                "seniority": "Senior (L5)",
            },
            files={"file": ("binary.txt", b"Valid prefix\x00binary", "text/plain")},
        )
        assert null_bytes_upload.status_code == 400
        assert null_bytes_upload.json()["error"]["code"] == "VALIDATION_ERROR"


def test_span_verifier_snaps_whitespace_and_case_to_verbatim_slice(
    make_test_app: Callable[..., FastAPI],
) -> None:
    snapped_output = _build_valid_llm_output(
        finding_excerpt='"\u2022 must be a rockstar   self-starter who thrives in fast\u2013paced ambiguity."'
    )
    for test_client in _make_role_client(make_test_app, FakeAIProvider(output=snapped_output)):
        resp = test_client.post(
            "/api/roles/audit",
            json={
                "title": "Senior Software Engineer",
                "role_family": "Engineering",
                "seniority": "Senior (L5)",
                "job_description": SAMPLE_JD,
            },
        )
        assert resp.status_code == 201
        first_finding = resp.json()["findings"][0]
        assert first_finding["excerpt"] == "Must be a rockstar self-starter who thrives in fast-paced ambiguity."


def test_auditor_performs_single_bounded_retry_on_unmatched_excerpt(
    make_test_app: Callable[..., FastAPI],
) -> None:
    bad_first = _build_valid_llm_output(
        requirement_excerpt="Paraphrased requirement not verbatim in source."
    )
    good_second = _build_valid_llm_output()
    fake = FakeAIProvider(outputs=[bad_first, good_second])
    for test_client in _make_role_client(make_test_app, fake):
        resp = test_client.post(
            "/api/roles/audit",
            json={
                "title": "Senior Software Engineer",
                "role_family": "Engineering",
                "seniority": "Senior (L5)",
                "job_description": SAMPLE_JD,
            },
        )
        assert resp.status_code == 201
        assert fake.calls == 2
        assert test_client.get("/api/roles").json()["total"] == 1


def test_span_verifier_rejects_fabricated_finding_and_requirement_excerpts(
    make_test_app: Callable[..., FastAPI],
) -> None:
    fabricated_finding_output = _build_valid_llm_output(
        finding_excerpt="This quote does not exist anywhere in the job description."
    )
    for test_client in _make_role_client(
        make_test_app, FakeAIProvider(output=fabricated_finding_output)
    ):
        resp = test_client.post(
            "/api/roles/audit",
            json={
                "title": "Senior Software Engineer",
                "role_family": "Engineering",
                "seniority": "Senior (L5)",
                "job_description": SAMPLE_JD,
            },
        )
        assert resp.status_code == 502
        assert resp.json()["error"]["code"] == "AI_PROVIDER_ERROR"
        assert test_client.get("/api/roles").json()["total"] == 0

    fabricated_req_output = _build_valid_llm_output(
        requirement_excerpt="Fabricated requirement quote not in source."
    )
    for test_client in _make_role_client(
        make_test_app, FakeAIProvider(output=fabricated_req_output)
    ):
        resp = test_client.post(
            "/api/roles/audit",
            json={
                "title": "Senior Software Engineer",
                "role_family": "Engineering",
                "seniority": "Senior (L5)",
                "job_description": SAMPLE_JD,
            },
        )
        assert resp.status_code == 502
        assert resp.json()["error"]["code"] == "AI_PROVIDER_ERROR"
        assert test_client.get("/api/roles").json()["total"] == 0


def test_audit_returns_configuration_error_when_groq_key_missing_and_502_on_provider_failure(
    make_test_app: Callable[..., FastAPI],
) -> None:
    for test_client in _make_role_client(
        make_test_app,
        fake_provider=None,
        groq_api_key="your_groq_api_key_here",
    ):
        resp = test_client.post(
            "/api/roles/audit",
            json={
                "title": "Senior Software Engineer",
                "role_family": "Engineering",
                "seniority": "Senior (L5)",
                "job_description": SAMPLE_JD,
            },
        )
        assert resp.status_code == 503
        assert resp.json()["error"]["code"] == "CONFIGURATION_ERROR"
        assert resp.json()["error"]["message"] == (
            "Clara is not configured for this operation. Please contact your administrator."
        )

    failing_fake = FakeAIProvider(error=AIProviderError("Groq request failed: APITimeoutError."))
    for test_client in _make_role_client(make_test_app, failing_fake):
        resp = test_client.post(
            "/api/roles/audit",
            json={
                "title": "Senior Software Engineer",
                "role_family": "Engineering",
                "seniority": "Senior (L5)",
                "job_description": SAMPLE_JD,
            },
        )
        assert resp.status_code == 502
        assert resp.json()["error"]["code"] == "AI_PROVIDER_ERROR"


def test_approve_role_and_review_finding_persist_versions_and_audit_events(
    make_test_app: Callable[..., FastAPI],
    db_session: Session,
) -> None:
    fake = FakeAIProvider()
    for test_client in _make_role_client(make_test_app, fake):
        created = test_client.post(
            "/api/roles/audit",
            json={
                "title": "Senior Software Engineer",
                "role_family": "Engineering",
                "seniority": "Senior (L5)",
                "job_description": SAMPLE_JD,
            },
        ).json()
        role_id = created["id"]
        finding_id = created["findings"][0]["id"]

        review_resp = test_client.patch(
            f"/api/findings/{finding_id}",
            json={
                "review_status": "accepted",
                "review_rationale": "Confirmed subjective wording should be replaced before posting.",
                "reviewed_by": "Priya Nair",
            },
        )
        assert review_resp.status_code == 200
        assert review_resp.json()["review_status"] == "accepted"
        assert review_resp.json()["reviewed_by"] == "Priya Nair"

        findings_filtered = test_client.get(
            f"/api/findings?role_id={role_id}&review_status=accepted"
        )
        assert findings_filtered.status_code == 200
        assert findings_filtered.json()["total"] == 1

        edited_brief = created["revised_description"] + "\n- Participates in structured rubric interviews."
        approve_resp = test_client.post(
            f"/api/roles/{role_id}/approve",
            json={
                "revised_description": edited_brief,
                "rubric": created["rubric"],
                "reviewer_name": "Priya Nair",
                "approval_notes": "Approved for Q1 Engineering hiring.",
            },
        )
        assert approve_resp.status_code == 200
        approved = approve_resp.json()
        assert approved["status"] == "approved"
        assert approved["rubric_version"] == 2
        assert approved["rubric"]["version"] == 2
        assert approved["approved_by"] == "Priya Nair"
        assert approved["original_description"] == SAMPLE_JD.strip()
        assert approved["revised_description"] == edited_brief
        assert [ev["action"] for ev in approved["audit_events"]] == ["audited", "approved"]

        missing_resp = test_client.get(f"/api/roles/{uuid.uuid4()}")
        assert missing_resp.status_code == 404
        assert missing_resp.json()["error"]["code"] == "NOT_FOUND"


def test_role_workspace_prioritization_draft_and_regenerate(
    make_test_app: Callable[..., FastAPI],
) -> None:
    for test_client in _make_role_client(
        make_test_app, FakeAIProvider(outputs=[_build_valid_llm_output(), _build_valid_llm_output()])
    ):
        empty_ws = test_client.get("/api/roles/workspace")
        assert empty_ws.status_code == 200
        assert empty_ws.json()["summary"]["total_job_descriptions"] == 0

        create_resp = test_client.post(
            "/api/roles/audit",
            json={
                "title": "Senior Backend Engineer",
                "role_family": "Engineering",
                "seniority": "Senior (L5)",
                "job_description": SAMPLE_JD,
            },
        )
        assert create_resp.status_code == 201
        role_id = create_resp.json()["id"]

        ws_resp = test_client.get("/api/roles/workspace")
        assert ws_resp.status_code == 200
        ws = ws_resp.json()
        assert ws["summary"]["total_job_descriptions"] == 1
        assert ws["summary"]["roles_requiring_review"] == 1
        assert ws["summary"]["high_priority_audits"] == 1
        assert len(ws["priority_queue"]) == 1
        assert ws["priority_queue"][0]["priority"] == "High"
        assert len(ws["priority_queue"][0]["priority_reasons"]) >= 1

        draft_text = create_resp.json()["revised_description"] + "\n- Added manual clarity edit."
        draft_resp = test_client.post(
            f"/api/roles/{role_id}/draft",
            json={
                "revised_description": draft_text,
                "saved_by": "Priya Nair",
                "notes": "Saved work-in-progress edits.",
            },
        )
        assert draft_resp.status_code == 200
        assert draft_resp.json()["revised_description"] == draft_text
        assert [ev["action"] for ev in draft_resp.json()["audit_events"]] == [
            "audited",
            "draft_saved",
        ]

        regen_resp = test_client.post(f"/api/roles/{role_id}/regenerate")
        assert regen_resp.status_code == 200
        regen = regen_resp.json()
        assert regen["rubric_version"] == 2
        assert regen["rubric"]["version"] == 2
        assert [ev["action"] for ev in regen["audit_events"]] == [
            "audited",
            "draft_saved",
            "regenerated",
        ]
