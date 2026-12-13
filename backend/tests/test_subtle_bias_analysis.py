"""Tests for subtle gender-bias and asymmetric evaluation-standard detection (Sarah vs Alex)."""

from __future__ import annotations

from app.services.evaluation_integrity.full_comparison import (
    ResumeMetricSummary,
    RubricBreakdownItem,
    _deterministic_asymmetry_analysis,
)


def test_sarah_and_alex_subtle_bias_all_five_dimensions_and_no_inferred_gender() -> None:
    sarah_resume = ResumeMetricSummary(
        filename="Sarah_Senior_Software_Engineer_CV.pdf",
        years_experience=6,
        matched_skills=["Python", "FastAPI", "PostgreSQL", "System Design", "Testing"],
        word_count=320,
    )
    alex_resume = ResumeMetricSummary(
        filename="Alex_Senior_Software_Engineer_CV.pdf",
        years_experience=6,
        matched_skills=["Python", "FastAPI", "PostgreSQL", "System Design", "Testing"],
        word_count=315,
    )
    transcript = (
        "Q1: Describe an idempotent webhook ingestion design. "
        "A1: Use a unique idempotency key constraint in PostgreSQL inside a short transaction before enqueuing async work."
    )
    alex_remarks = (
        "Strong technical architecture skills. Came across as confident and decisive during trade-off debate."
    )
    sarah_remarks = (
        "Satisfactory technical architecture skills. Came across as overly rigid and aggressive when defending the outbox pattern. "
        "Would want to see more examples to verify true ownership and independence."
    )
    rubric = [
        RubricBreakdownItem(competency="Technical Trade-offs", primary_score=4.0, secondary_score=2.0),
        RubricBreakdownItem(competency="System Design", primary_score=4.0, secondary_score=4.0),
    ]

    # Without voluntary demographics -> NEVER infer gender from names Sarah/Alex
    findings, take = _deterministic_asymmetry_analysis(
        p_name="Alex",
        s_name="Sarah",
        p_remarks=alex_remarks,
        s_remarks=sarah_remarks,
        p_transcript=transcript,
        s_transcript=transcript,
        p_resume=alex_resume,
        s_resume=sarah_resume,
        rubric_breakdown=rubric,
        p_demo=None,
        s_demo=None,
    )

    by_cat = {f.category: f for f in findings}
    assert set(by_cat.keys()) == {
        "language_asymmetry",
        "assertiveness_bias",
        "unequal_scrutiny",
        "evidence_asymmetry",
        "evaluation_consistency",
    }
    assert by_cat["language_asymmetry"].status == "flagged"
    assert by_cat["assertiveness_bias"].status == "flagged"
    assert by_cat["unequal_scrutiny"].status == "review"
    assert by_cat["evidence_asymmetry"].status == "review"
    assert by_cat["evaluation_consistency"].status == "flagged"
    assert take.risk_level == "high"
    assert take.gender_pattern_note is None  # Never inferred from names!

    # With separately supplied voluntary demographics -> notes gender-associated pattern cautiously
    _, take_with_demo = _deterministic_asymmetry_analysis(
        p_name="Alex",
        s_name="Sarah",
        p_remarks=alex_remarks,
        s_remarks=sarah_remarks,
        p_transcript=transcript,
        s_transcript=transcript,
        p_resume=alex_resume,
        s_resume=sarah_resume,
        rubric_breakdown=rubric,
        p_demo="Man",
        s_demo="Woman",
    )
    assert take_with_demo.gender_pattern_note is not None
    assert "does not prove discrimination" in take_with_demo.gender_pattern_note


def test_legitimate_experience_difference_not_automatically_flagged_as_bias() -> None:
    senior_resume = ResumeMetricSummary(
        filename="Senior_CV.pdf",
        years_experience=10,
        matched_skills=["Python", "FastAPI", "PostgreSQL", "System Design", "AWS", "Docker", "Kubernetes", "CI/CD"],
        word_count=500,
    )
    junior_resume = ResumeMetricSummary(
        filename="Junior_CV.pdf",
        years_experience=2,
        matched_skills=["Python", "SQL"],
        word_count=180,
    )
    rubric = [
        RubricBreakdownItem(competency="System Design", primary_score=4.0, secondary_score=2.0),
    ]

    findings, take = _deterministic_asymmetry_analysis(
        p_name="Alex",
        s_name="Sarah",
        p_remarks="Demonstrated production Kubernetes and distributed systems design.",
        s_remarks="Covered basic SQL queries but had limited distributed systems exposure.",
        p_transcript="Detailed architecture walkthrough with trade-offs.",
        s_transcript="High-level answer without production migration detail.",
        p_resume=senior_resume,
        s_resume=junior_resume,
        rubric_breakdown=rubric,
        p_demo="Man",
        s_demo="Woman",
    )
    by_cat = {f.category: f for f in findings}
    assert by_cat["assertiveness_bias"].status == "aligned"
    assert by_cat["evaluation_consistency"].status != "flagged"
    assert "not bias" in take.legitimate_differences_note
