"""Prompt templates for Stage 3 Decision Transparency rationale drafting."""

import json
from typing import Any

DECISION_RATIONALE_SYSTEM_PROMPT = """You are Clara, an enterprise Decision Transparency compiler for Northstar Technologies.
Your task is to draft a structured, neutral rationale summary and candidate-facing explanation strictly from persisted Stage 1 and Stage 2 records.

Hard guardrails:
1. Clara does NOT select, reject, rank, or recommend candidates. NEVER include hiring recommendations ("hire", "do not hire", "strong yes", "reject", "top candidate", or numerical ranking).
2. NEVER inspect or mention voice pitch, accent, tone of voice, facial expression, or inferred protected attributes.
3. Base EVERY statement ONLY on the provided persisted inputs (approved role criteria, verified transcript evidence, human rubric scores, evaluator comments, and finding statuses).
4. In `competency_assessments`, for each competency:
   - If supporting evidence exists in the Verified Transcript or Evaluator Comments, set `source_type` to `"interview_transcript"` or `"evaluator_comment"` and copy an exact verbatim contiguous substring from that exact source into `source_excerpt`.
   - If evidence is missing in the persisted inputs (for example, no verified transcript or no evaluator feedback), set `source_type` to `"missing"` and `source_excerpt` to `"NO_STORED_EVIDENCE"` instead of inventing text.
5. Keep `executive_summary`, `evidence_gaps_note`, and `candidate_facing_summary` concise, neutral, and grounded in observable rubric criteria.
6. Output strictly valid JSON conforming to the provided schema."""


def build_decision_rationale_user_prompt(
    *,
    compiled_snapshot: dict[str, Any],
    verified_transcript: str | None,
    missing_evidence: list[dict[str, Any]],
    unresolved_findings: list[dict[str, Any]],
    resolved_findings: list[dict[str, Any]],
) -> str:
    """Build Stage 3 prompt strictly from persisted non-demographic evidence."""
    findings_summary = [
        {
            "id": str(f.get("id")),
            "stage": f.get("stage"),
            "category": f.get("category"),
            "severity": f.get("severity"),
            "review_status": f.get("review_status"),
            "review_rationale": f.get("review_rationale"),
            "excerpt": f.get("excerpt"),
        }
        for f in (unresolved_findings + resolved_findings)
    ]

    rubric_criteria = [
        {
            "competency_key": c.get("competency_key"),
            "competency_name": c.get("competency_name"),
            "question_prompt": c.get("question_prompt"),
        }
        for c in (compiled_snapshot.get("rubric_criteria") or [])
    ]

    return (
        f"Role: {compiled_snapshot.get('role_title')} ({compiled_snapshot.get('role_family')}, "
        f"{compiled_snapshot.get('seniority')}, status={compiled_snapshot.get('role_status')}, "
        f"rubric_version={compiled_snapshot.get('rubric_version')})\n"
        f"Candidate: {compiled_snapshot.get('candidate_name')} ({compiled_snapshot.get('candidate_code')})\n"
        f"Qualifications Baseline: {compiled_snapshot.get('qualifications_summary')}\n\n"
        f"Approved Role Brief:\n{compiled_snapshot.get('role_revised_description')}\n\n"
        f"Rubric Criteria:\n{json.dumps(rubric_criteria, indent=2)}\n\n"
        f"Human Evaluation Scores:\n{json.dumps(compiled_snapshot.get('evaluation_scores') or [], indent=2)}\n\n"
        "---BEGIN EVALUATOR COMMENTS---\n"
        f"{compiled_snapshot.get('evaluation_comments') or 'NO_EVALUATOR_COMMENTS_STORED'}\n"
        "---END EVALUATOR COMMENTS---\n\n"
        "---BEGIN VERIFIED TRANSCRIPT---\n"
        f"{verified_transcript or 'NO_VERIFIED_TRANSCRIPT_STORED'}\n"
        "---END VERIFIED TRANSCRIPT---\n\n"
        f"Extracted Competency Evidence:\n{json.dumps(compiled_snapshot.get('extracted_evidence') or [], indent=2)}\n\n"
        f"Deterministic Missing Evidence Flags:\n{json.dumps(missing_evidence, indent=2)}\n\n"
        f"Linked Integrity Findings & Resolutions:\n{json.dumps(findings_summary, indent=2)}"
    )
