"""Deterministic source-span verification for Stage 1 Role Integrity."""

from dataclasses import dataclass
import re

from app.core.exceptions import AIProviderError
from app.schemas.role_integrity import (
    AmbiguousPhrase,
    CompetencyMapping,
    ExtractedRequirement,
    ExtractedResponsibility,
    ExtractedSkill,
    FindingCategory,
    FindingSeverity,
    RoleAuditLLMOutput,
    RoleExtractionData,
    RoleRubric,
    RubricCriterion,
    ScoringAnchors,
    SeniorityAssessment,
)


_TYPOGRAPHIC_TRANSLATION = str.maketrans(
    {
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u2013": "-",
        "\u2014": "-",
        "\u00a0": " ",
    }
)


def normalize_source_text(text: str) -> str:
    """Normalize line endings and outer whitespace so character offsets remain stable."""
    return text.replace("\r\n", "\n").replace("\r", "\n").strip()


def _candidate_excerpt_variants(excerpt: str) -> list[str]:
    """Generate safe, strictly literal cleanup variants of an LLM-copied excerpt."""
    base = excerpt.strip()
    if not base:
        return []

    variants: list[str] = [base]
    if len(base) >= 4 and (
        (base.startswith('"') and base.endswith('"'))
        or (base.startswith("'") and base.endswith("'"))
        or (base.startswith("\u201c") and base.endswith("\u201d"))
    ):
        variants.append(base[1:-1].strip())

    expanded: list[str] = []
    for item in variants:
        if item and item not in expanded:
            expanded.append(item)
        stripped_bullet = re.sub(r"^(?:[-*\u2022]|\d+\.)\s+", "", item).strip()
        if stripped_bullet and stripped_bullet not in expanded:
            expanded.append(stripped_bullet)
    return expanded


def _match_in_source(source_text: str, candidate: str) -> tuple[str, int, int] | None:
    if len(candidate) < 2:
        return None

    exact_idx = source_text.find(candidate)
    if exact_idx != -1:
        end = exact_idx + len(candidate)
        return source_text[exact_idx:end], exact_idx, end

    lowered_idx = source_text.lower().find(candidate.lower())
    if lowered_idx != -1:
        end = lowered_idx + len(candidate)
        return source_text[lowered_idx:end], lowered_idx, end

    norm_source = source_text.translate(_TYPOGRAPHIC_TRANSLATION)
    norm_candidate = candidate.translate(_TYPOGRAPHIC_TRANSLATION)
    tokens = [re.escape(token) for token in norm_candidate.split()]
    if not tokens:
        return None
    pattern = r"\s+".join(tokens)
    match = re.search(pattern, norm_source, flags=re.IGNORECASE)
    if match:
        start, end = match.span()
        return source_text[start:end], start, end

    return None


def resolve_excerpt_span(source_text: str, excerpt: str) -> tuple[str, int, int] | None:
    """Locate ``excerpt`` inside ``source_text`` and return ``(verbatim_slice, start, end)``.

    Resolution order across safe literal cleanup variants:
    1. Exact substring match.
    2. Case-insensitive substring match (returns exact slice from ``source_text``).
    3. Typographic-punctuation & whitespace-collapsed match (returns exact slice from ``source_text``).
    Returns ``None`` if the excerpt cannot be grounded in ``source_text``.
    """
    for candidate in _candidate_excerpt_variants(excerpt):
        matched = _match_in_source(source_text, candidate)
        if matched is not None:
            return matched

    return None


@dataclass(frozen=True)
class VerifiedFindingInput:
    category: FindingCategory
    severity: FindingSeverity
    excerpt: str
    char_start: int
    char_end: int
    rationale: str
    suggested_revision: str | None


@dataclass(frozen=True)
class VerifiedRoleAuditData:
    extracted_data: RoleExtractionData
    competencies: list[CompetencyMapping]
    rubric: RoleRubric
    findings: list[VerifiedFindingInput]
    revised_description: str


def _require_span(
    source_text: str,
    excerpt: str,
    *,
    context: str,
    index: int,
) -> tuple[str, int, int]:
    resolved = resolve_excerpt_span(source_text, excerpt)
    if resolved is None:
        raise AIProviderError(
            f"AI output contained a {context} item without a valid verbatim source span.",
            details={
                "context": context,
                "index": index,
                "unmatched_excerpt": excerpt[:200],
            },
        )
    verbatim, char_start, char_end = resolved
    if source_text[char_start:char_end] != verbatim:
        raise AIProviderError(
            "Internal source-span invariant failed.",
            details={"context": context, "index": index},
        )
    return verbatim, char_start, char_end


def verify_llm_output_spans(
    source_text: str,
    llm_output: RoleAuditLLMOutput,
) -> VerifiedRoleAuditData:
    """Verify every extracted item and audit finding against ``source_text``."""
    responsibilities: list[ExtractedResponsibility] = []
    for idx, item in enumerate(llm_output.responsibilities):
        verbatim, start, end = _require_span(
            source_text, item.excerpt, context="responsibility", index=idx
        )
        responsibilities.append(
            ExtractedResponsibility(
                text=item.text.strip(),
                excerpt=verbatim,
                char_start=start,
                char_end=end,
            )
        )

    requirements: list[ExtractedRequirement] = []
    for idx, item in enumerate(llm_output.requirements):
        verbatim, start, end = _require_span(
            source_text, item.excerpt, context="requirement", index=idx
        )
        requirements.append(
            ExtractedRequirement(
                text=item.text.strip(),
                classification=item.classification,
                justification_note=item.justification_note.strip(),
                excerpt=verbatim,
                char_start=start,
                char_end=end,
            )
        )

    skills: list[ExtractedSkill] = []
    for idx, item in enumerate(llm_output.skills):
        verbatim, start, end = _require_span(
            source_text, item.excerpt, context="skill", index=idx
        )
        skills.append(
            ExtractedSkill(
                name=item.name.strip(),
                category=item.category,
                classification=item.classification,
                excerpt=verbatim,
                char_start=start,
                char_end=end,
            )
        )

    ambiguous_wording: list[AmbiguousPhrase] = []
    for idx, item in enumerate(llm_output.ambiguous_wording):
        verbatim, start, end = _require_span(
            source_text, item.excerpt, context="ambiguous_wording", index=idx
        )
        ambiguous_wording.append(
            AmbiguousPhrase(
                phrase=item.phrase.strip(),
                reason=item.reason.strip(),
                suggested_clarification=item.suggested_clarification.strip(),
                excerpt=verbatim,
                char_start=start,
                char_end=end,
            )
        )

    verified_findings: list[VerifiedFindingInput] = []
    for idx, item in enumerate(llm_output.findings):
        verbatim, start, end = _require_span(
            source_text, item.excerpt, context="finding", index=idx
        )
        verified_findings.append(
            VerifiedFindingInput(
                category=item.category,
                severity=item.severity,
                excerpt=verbatim,
                char_start=start,
                char_end=end,
                rationale=item.rationale.strip(),
                suggested_revision=item.suggested_revision.strip() or None,
            )
        )

    extracted_data = RoleExtractionData(
        responsibilities=responsibilities,
        requirements=requirements,
        skills=skills,
        ambiguous_wording=ambiguous_wording,
        seniority_assessment=SeniorityAssessment(
            stated_seniority=llm_output.seniority_assessment.stated_seniority.strip(),
            observed_signals=[
                s.strip() for s in llm_output.seniority_assessment.observed_signals if s.strip()
            ],
            alignment=llm_output.seniority_assessment.alignment,
            summary=llm_output.seniority_assessment.summary.strip(),
        ),
    )

    competencies = [
        CompetencyMapping(
            key=comp.key.strip(),
            name=comp.name.strip(),
            description=comp.description.strip(),
            mapped_requirements=[r.strip() for r in comp.mapped_requirements if r.strip()],
            observable_signals=[s.strip() for s in comp.observable_signals if s.strip()],
        )
        for comp in llm_output.competencies
    ]

    rubric = RoleRubric(
        version=1,
        summary=llm_output.rubric_summary.strip(),
        criteria=[
            RubricCriterion(
                competency_key=c.competency_key.strip(),
                competency_name=c.competency_name.strip(),
                question_prompt=c.question_prompt.strip(),
                linked_requirements=[r.strip() for r in c.linked_requirements if r.strip()],
                scoring_anchors=ScoringAnchors(
                    level_1_below_bar=c.scoring_anchors.level_1_below_bar.strip(),
                    level_2_developing=c.scoring_anchors.level_2_developing.strip(),
                    level_3_meets_bar=c.scoring_anchors.level_3_meets_bar.strip(),
                    level_4_exceeds_bar=c.scoring_anchors.level_4_exceeds_bar.strip(),
                ),
            )
            for c in llm_output.rubric_criteria
        ],
    )

    return VerifiedRoleAuditData(
        extracted_data=extracted_data,
        competencies=competencies,
        rubric=rubric,
        findings=verified_findings,
        revised_description=llm_output.revised_description.strip(),
    )
