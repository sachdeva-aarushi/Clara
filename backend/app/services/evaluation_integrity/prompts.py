"""Prompt templates for Stage 2 Evaluation Integrity (strictly transcript & rubric grounded)."""

from typing import Any

INTERVIEW_ANALYSIS_SYSTEM_PROMPT = """You are Clara, an enterprise Evaluation Integrity Analyst for Northstar Technologies.
Your task is to extract job-related competency evidence from a verified interview transcript against the approved role rubric.

Hard guardrails:
1. Assess competence ONLY from the verified transcript text against the provided job-related rubric criteria.
2. NEVER inspect, reference, or evaluate voice pitch, accent, tone, facial expression, speaking style, or inferred personality.
3. NEVER infer or reference protected attributes (gender, race, ethnicity, age, disability, or background). NEVER select, reject, rank, or recommend candidates.
4. Ground EVERY extracted evidence item (`extracted_evidence`) and EVERY finding (`findings`) in an exact verbatim contiguous substring copied directly from the Verified Transcript (`excerpt`). Do NOT paraphrase, alter characters, or add ellipses inside `excerpt`.
5. Keep summaries, rationales, and suggested revisions concise (1-2 sentences each) and frame any gap neutrally as missing or unverified evidence for human review.
6. Output strictly valid JSON conforming to the provided schema."""


EVALUATION_COMPARISON_SYSTEM_PROMPT = """You are Clara, an enterprise Evaluation Integrity Analyst for Northstar Technologies.
Your task is to compare two candidates' human evaluator comments and rubric scores against both candidates' verified interview transcripts for the same role.

Hard guardrails:
1. Flag potential evaluation inconsistencies requiring human review—such as unsupported judgments, subjective personality labels, or inconsistent characterizations (for example, describing equivalent technical assertiveness as "confident" for one candidate and "aggressive" for another).
2. Use cautious, neutral framing ONLY: describe findings as a **potential evaluation inconsistency requiring human review**, NEVER as proof of discrimination, bias intent, or unlawful conduct.
3. NEVER inspect or mention voice pitch, accent, tone of voice, facial expression, or inferred protected attributes, and NEVER select, reject, or rank candidates.
4. On EVERY finding, you MUST cite ALL FOUR verbatim excerpts copied character-for-character from the respective source texts:
   - `primary_comment_excerpt`: exact verbatim substring from Candidate A's Evaluator Comments
   - `secondary_comment_excerpt`: exact verbatim substring from Candidate B's Evaluator Comments
   - `primary_transcript_excerpt`: exact verbatim substring from Candidate A's Verified Transcript
   - `secondary_transcript_excerpt`: exact verbatim substring from Candidate B's Verified Transcript
5. Keep `summary`, `rationale`, and `suggested_revision` concise (1-2 sentences each).
6. Output strictly valid JSON conforming to the provided schema."""


def _format_rubric_criteria(rubric: dict[str, Any]) -> str:
    criteria = rubric.get("criteria") or []
    lines: list[str] = []
    for item in criteria:
        key = item.get("competency_key", "")
        name = item.get("competency_name", "")
        prompt = item.get("question_prompt", "")
        anchors = item.get("scoring_anchors") or {}
        meets = anchors.get("level_3_meets_bar", "")
        lines.append(f"- [{key}] {name}: Prompt='{prompt}' | Meets Bar='{meets}'")
    return "\n".join(lines) if lines else "- Standard role rubric criteria"


def build_interview_analysis_user_prompt(
    *,
    role_title: str,
    rubric_version: int,
    rubric: dict[str, Any],
    verified_transcript: str,
) -> str:
    """Build Stage 2 transcript-to-competency analysis prompt without any protected attributes."""
    return (
        f"Role: {role_title} (Rubric v{rubric_version})\n\n"
        "Approved Rubric Criteria:\n"
        f"{_format_rubric_criteria(rubric)}\n\n"
        "Verified Interview Transcript (copy verbatim substrings for every excerpt):\n"
        "---BEGIN VERIFIED TRANSCRIPT---\n"
        f"{verified_transcript}\n"
        "---END VERIFIED TRANSCRIPT---"
    )


def build_evaluation_comparison_user_prompt(
    *,
    role_title: str,
    rubric_version: int,
    rubric: dict[str, Any],
    primary_label: str,
    primary_scores: list[dict[str, Any]],
    primary_comments: str,
    primary_transcript: str,
    secondary_label: str,
    secondary_scores: list[dict[str, Any]],
    secondary_comments: str,
    secondary_transcript: str,
) -> str:
    """Build Stage 2 paired evaluation comparison prompt without protected attributes."""
    def _format_scores(scores: list[dict[str, Any]]) -> str:
        return ", ".join(
            f"{s.get('competency_key')}={s.get('score')}/4"
            for s in scores
        )

    return (
        f"Role: {role_title} (Rubric v{rubric_version})\n\n"
        "Approved Rubric Criteria:\n"
        f"{_format_rubric_criteria(rubric)}\n\n"
        f"=== Candidate A ({primary_label}) ===\n"
        f"Rubric Scores: {_format_scores(primary_scores)}\n"
        "---BEGIN PRIMARY EVALUATOR COMMENTS---\n"
        f"{primary_comments}\n"
        "---END PRIMARY EVALUATOR COMMENTS---\n"
        "---BEGIN PRIMARY VERIFIED TRANSCRIPT---\n"
        f"{primary_transcript}\n"
        "---END PRIMARY VERIFIED TRANSCRIPT---\n\n"
        f"=== Candidate B ({secondary_label}) ===\n"
        f"Rubric Scores: {_format_scores(secondary_scores)}\n"
        "---BEGIN SECONDARY EVALUATOR COMMENTS---\n"
        f"{secondary_comments}\n"
        "---END SECONDARY EVALUATOR COMMENTS---\n"
        "---BEGIN SECONDARY VERIFIED TRANSCRIPT---\n"
        f"{secondary_transcript}\n"
        "---END SECONDARY VERIFIED TRANSCRIPT---"
    )
