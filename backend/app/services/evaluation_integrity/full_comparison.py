"""Full candidate comparison engine analyzing resumes, transcripts, and evaluator remarks
against the shared approved job description and competency rubric.

Detects subtle evaluation asymmetries across five dimensions:
1. Language asymmetry
2. Assertiveness bias
3. Unequal scrutiny
4. Evidence asymmetry
5. Evaluation consistency

Strictly separates voluntarily reported demographic data (never inferred from names or resumes)
and avoids unsupported confidence/tone scores, automatic ranking, or hiring recommendations.
"""

from __future__ import annotations

import io
import re
from typing import Callable, Literal
from uuid import UUID

from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import NotFoundError, ValidationError
from app.models.interview import Interview
from app.models.role import Role
from app.services.ai.base import AIProvider

KNOWN_SKILLS: tuple[str, ...] = (
    "Python",
    "TypeScript",
    "JavaScript",
    "React",
    "Next.js",
    "FastAPI",
    "Django",
    "Node.js",
    "Go",
    "Java",
    "PostgreSQL",
    "MySQL",
    "Redis",
    "SQL",
    "Docker",
    "Kubernetes",
    "AWS",
    "GCP",
    "Azure",
    "Terraform",
    "GraphQL",
    "REST",
    "System Design",
    "Microservices",
    "CI/CD",
    "Testing",
    "Leadership",
    "Mentorship",
)

# 1. Language asymmetry terms
STRONG_TECH_TERMS = (
    "exceptional",
    "outstanding",
    "strong",
    "excellent",
    "impressive",
    "stellar",
    "mastery",
    "deep expertise",
    "natural leader",
)
MUTED_TECH_TERMS = (
    "satisfactory",
    "adequate",
    "acceptable",
    "decent",
    "competent enough",
    "meets baseline",
    "passable",
    "fine",
    "basic",
)

# 2. Assertiveness bias terms
POSITIVE_ASSERTIVE_TERMS = (
    "confident",
    "decisive",
    "authoritative",
    "commanding",
    "direct",
    "assertive",
    "executive presence",
)
NEGATIVE_ASSERTIVE_TERMS = (
    "aggressive",
    "forceful",
    "forcefully",
    "abrasive",
    "bossy",
    "rigid",
    "overly rigid",
    "soften",
    "pushy",
    "combative",
    "confrontational",
)

# 3. Unequal scrutiny terms
SCRUTINY_TERMS = (
    "independent",
    "independence",
    "hand-holding",
    "hand holding",
    "true ownership",
    "actual ownership",
    "question whether",
    "unsure if",
    "doubt",
    "relied on team",
    "disagreeing with senior",
    "culture fit",
    "polish",
    "ready to lead",
    "readiness",
)

# 4. Evidence asymmetry terms
EVIDENCE_DEMAND_TERMS = (
    "more proof",
    "additional proof",
    "would want to see more",
    "needs more examples",
    "unproven",
    "not convinced",
    "insufficient evidence",
    "verify further",
    "double-check",
    "follow-up required",
    "need to confirm",
)

AsymmetryCategory = Literal[
    "language_asymmetry",
    "assertiveness_bias",
    "unequal_scrutiny",
    "evidence_asymmetry",
    "evaluation_consistency",
]

AsymmetryStatus = Literal["flagged", "review", "aligned"]


class ResumeExtractResponse(BaseModel):
    filename: str
    text: str
    word_count: int
    years_experience: int
    matched_skills: list[str]
    extracted_candidate_name: str | None = None


class FullComparisonRequest(BaseModel):
    primary_interview_id: UUID
    secondary_interview_id: UUID
    primary_resume_text: str | None = None
    secondary_resume_text: str | None = None
    primary_resume_filename: str | None = None
    secondary_resume_filename: str | None = None
    primary_remarks: str | None = None
    secondary_remarks: str | None = None
    # Separately supplied, voluntarily reported demographics ONLY — never inferred
    primary_voluntary_demographic: str | None = None
    secondary_voluntary_demographic: str | None = None


class RubricBreakdownItem(BaseModel):
    competency: str
    primary_score: float | None = Field(default=None, ge=0, le=4)
    secondary_score: float | None = Field(default=None, ge=0, le=4)


class ResumeMetricSummary(BaseModel):
    filename: str | None = None
    years_experience: int
    matched_skills: list[str]
    word_count: int


class RubricEvidenceMappingItem(BaseModel):
    competency_key: str
    requirement: str
    primary_resume_excerpt: str
    primary_transcript_excerpt: str
    primary_transcript_timestamp: str | None = None
    primary_coverage: Literal["strong", "partial", "missing"]
    primary_evaluator_score: float | None = None
    primary_evaluator_remarks: str
    secondary_resume_excerpt: str
    secondary_transcript_excerpt: str
    secondary_transcript_timestamp: str | None = None
    secondary_coverage: Literal["strong", "partial", "missing"]
    secondary_evaluator_score: float | None = None
    secondary_evaluator_remarks: str


class AsymmetryFinding(BaseModel):
    category: AsymmetryCategory
    label: str
    status: AsymmetryStatus
    severity: Literal["high", "medium", "low"]
    linked_requirement: str | None = None
    primary_excerpt: str
    secondary_excerpt: str
    explanation: str
    performance_vs_standard_note: str
    recommended_investigation: str


class ClarasTake(BaseModel):
    risk_level: Literal["high", "medium", "low"]
    headline: str
    summary: str
    gender_pattern_note: str | None = None
    legitimate_differences_note: str
    recommended_action: str
    flagged_contrasts: list[str] = Field(default_factory=list)


class FullComparisonResponse(BaseModel):
    primary_interview_id: str
    secondary_interview_id: str
    primary_name: str
    secondary_name: str
    primary_interviewer: str | None = None
    secondary_interviewer: str | None = None
    interview_conditions_note: str | None = None
    role_title: str
    rubric_version: int
    rubric_breakdown: list[RubricBreakdownItem]
    rubric_evidence_mapping: list[RubricEvidenceMappingItem] = Field(default_factory=list)
    primary_resume: ResumeMetricSummary
    secondary_resume: ResumeMetricSummary
    asymmetry_findings: list[AsymmetryFinding]
    claras_take: ClarasTake
    demographic_data_provided: bool
    analysis_source: Literal["groq", "deterministic"]


class _FullComparisonAIOutput(BaseModel):
    rubric_breakdown: list[RubricBreakdownItem]
    asymmetry_findings: list[AsymmetryFinding]
    claras_take: ClarasTake


def extract_resume_text_from_bytes(filename: str, content: bytes) -> ResumeExtractResponse:
    """Extract clean text, years of experience, and skills from PDF, DOCX, TXT, or MD."""
    if not content:
        raise ValidationError("Uploaded resume file is empty.")

    lower = filename.lower()
    raw_text = ""

    if lower.endswith(".pdf"):
        try:
            from pypdf import PdfReader

            reader = PdfReader(io.BytesIO(content))
            pages = [page.extract_text() or "" for page in reader.pages]
            raw_text = "\n".join(pages)
        except Exception as exc:
            raise ValidationError(f"Could not read PDF resume: {exc}") from exc
    elif lower.endswith(".docx"):
        try:
            import docx

            document = docx.Document(io.BytesIO(content))
            raw_text = "\n".join(p.text for p in document.paragraphs)
        except Exception as exc:
            raise ValidationError(f"Could not read DOCX resume: {exc}") from exc
    elif lower.endswith((".txt", ".md")):
        raw_text = content.decode("utf-8", errors="ignore")
    else:
        raise ValidationError("Supported resume formats are PDF, DOCX, TXT, and MD.")

    cleaned = re.sub(r"\s+", " ", raw_text).strip()
    word_count = len(cleaned.split()) if cleaned else 0
    years_match = re.findall(r"(\d{1,2})\+?\s*(?:years?|yrs?)", cleaned, flags=re.IGNORECASE)
    years_experience = max((int(y) for y in years_match if int(y) <= 40), default=0)
    lowered = cleaned.lower()
    matched_skills = [s for s in KNOWN_SKILLS if s.lower() in lowered]

    return ResumeExtractResponse(
        filename=filename,
        text=cleaned[:12000],
        word_count=word_count,
        years_experience=years_experience,
        matched_skills=matched_skills,
        extracted_candidate_name=_extract_candidate_name_from_resume(raw_text),
    )


def _extract_candidate_name_from_resume(raw_text: str) -> str | None:
    """Heuristically extract candidate name from top non-empty resume lines for user confirmation."""
    skip_tokens = ("resume", "curriculum", "vitae", "cv", "email", "phone", "http", "@", "linkedin", "github")
    for raw_line in raw_text.splitlines()[:8]:
        line = re.sub(r"[^A-Za-z\s\-'.]", " ", raw_line).strip()
        line = re.sub(r"\s+", " ", line)
        if not line or len(line) > 48:
            continue
        lowered = line.lower()
        if any(tok in lowered for tok in skip_tokens):
            continue
        words = line.split()
        if 2 <= len(words) <= 4 and all(w[0].isupper() for w in words if w):
            return line
    return None


def _resume_summary(filename: str | None, text: str) -> ResumeMetricSummary:
    cleaned = re.sub(r"\s+", " ", text).strip()
    word_count = len(cleaned.split()) if cleaned else 0
    years_match = re.findall(r"(\d{1,2})\+?\s*(?:years?|yrs?)", cleaned, flags=re.IGNORECASE)
    years = max((int(y) for y in years_match if int(y) <= 40), default=0)
    lowered = cleaned.lower()
    matched = [s for s in KNOWN_SKILLS if s.lower() in lowered]
    return ResumeMetricSummary(
        filename=filename,
        years_experience=years,
        matched_skills=matched,
        word_count=word_count,
    )


def _find_matching_sentence(text: str, terms: tuple[str, ...]) -> tuple[list[str], str]:
    """Return matched terms and the best sentence excerpt containing one of them."""
    if not text.strip():
        return [], "No remark or transcript excerpt provided."

    sentences = re.split(r"(?<=[.!?])\s+", text.strip())
    matched_terms: list[str] = []
    lower_full = text.lower()
    for term in terms:
        if term in lower_full:
            matched_terms.append(term)

    if matched_terms:
        for sentence in sentences:
            s_low = sentence.lower()
            if any(t in s_low for t in matched_terms):
                return matched_terms, sentence.strip()[:260]

    return [], (sentences[0].strip()[:220] if sentences else "No excerpt available.")


def _build_rubric_breakdown(
    role: Role | None,
    p_eval_scores: list[dict],
    s_eval_scores: list[dict],
) -> list[RubricBreakdownItem]:
    """Build grounded rubric scores strictly from persisted human/imported evaluation scores.

    Never invents 0.0 scores when competencies were not assessed.
    """
    if p_eval_scores or s_eval_scores:
        keys_order: list[tuple[str, str]] = []
        seen: set[str] = set()
        for entry in p_eval_scores + s_eval_scores:
            raw_key = str(entry.get("competency_key", entry.get("competency_name", ""))).strip()
            norm_key = raw_key.lower()
            name = str(entry.get("competency_name", raw_key)).strip()
            if norm_key and norm_key not in seen:
                seen.add(norm_key)
                keys_order.append((norm_key, name))

        p_map: dict[str, float] = {}
        for e in p_eval_scores:
            k = str(e.get("competency_key", e.get("competency_name", ""))).strip().lower()
            val = e.get("score")
            if k and val is not None and str(e.get("assessment_status", "assessed")) != "not_assessed":
                p_map[k] = round(min(4.0, max(0.0, float(val))), 1)

        s_map: dict[str, float] = {}
        for e in s_eval_scores:
            k = str(e.get("competency_key", e.get("competency_name", ""))).strip().lower()
            val = e.get("score")
            if k and val is not None and str(e.get("assessment_status", "assessed")) != "not_assessed":
                s_map[k] = round(min(4.0, max(0.0, float(val))), 1)

        return [
            RubricBreakdownItem(
                competency=name,
                primary_score=p_map.get(norm_key),
                secondary_score=s_map.get(norm_key),
            )
            for norm_key, name in keys_order
        ]

    return []


def _deterministic_asymmetry_analysis(
    p_name: str,
    s_name: str,
    p_remarks: str,
    s_remarks: str,
    p_transcript: str,
    s_transcript: str,
    p_resume: ResumeMetricSummary,
    s_resume: ResumeMetricSummary,
    rubric_breakdown: list[RubricBreakdownItem],
    p_demo: str | None,
    s_demo: str | None,
) -> tuple[list[AsymmetryFinding], ClarasTake]:
    """Perform deterministic, evidence-linked subtle bias & evaluation asymmetry analysis."""
    years_gap = abs(p_resume.years_experience - s_resume.years_experience)
    skill_gap = abs(len(p_resume.matched_skills) - len(s_resume.matched_skills))
    comparable_profile = years_gap <= 2 and skill_gap <= 2

    findings: list[AsymmetryFinding] = []
    contrasts: list[str] = []

    # 1. Language asymmetry
    p_strong, p_strong_ex = _find_matching_sentence(p_remarks, STRONG_TECH_TERMS)
    s_strong, s_strong_ex = _find_matching_sentence(s_remarks, STRONG_TECH_TERMS)
    p_muted, p_muted_ex = _find_matching_sentence(p_remarks, MUTED_TECH_TERMS)
    s_muted, s_muted_ex = _find_matching_sentence(s_remarks, MUTED_TECH_TERMS)

    lang_asym = (bool(p_strong) and bool(s_muted)) or (bool(s_strong) and bool(p_muted))
    if lang_asym:
        contrasts.append(
            f"Language asymmetry: praise terms ({', '.join(p_strong or s_strong)}) vs muted terms ({', '.join(s_muted or p_muted)})."
        )
    findings.append(
        AsymmetryFinding(
            category="language_asymmetry",
            label="Language Asymmetry",
            status="flagged" if (lang_asym and comparable_profile) else ("review" if lang_asym else "aligned"),
            severity="medium" if (lang_asym and comparable_profile) else "low",
            primary_excerpt=p_strong_ex if p_strong else (p_muted_ex if p_muted else p_remarks[:200] or "No remarks recorded."),
            secondary_excerpt=s_muted_ex if s_muted else (s_strong_ex if s_strong else s_remarks[:200] or "No remarks recorded."),
            explanation=(
                f"Comparable technical credentials appear described with noticeably stronger language for one candidate "
                f"({', '.join(p_strong or s_strong)}) than the other ({', '.join(s_muted or p_muted)})."
                if lang_asym
                else "No strong-vs-muted adjective asymmetry detected across recorded evaluator remarks."
            ),
            performance_vs_standard_note=(
                "Profiles are broadly comparable in extracted experience and matched skills; verify whether differing praise reflects distinct transcript answers."
                if comparable_profile
                else f"Note legitimate profile variance: {p_name} ({p_resume.years_experience} yrs, {len(p_resume.matched_skills)} skills) vs {s_name} ({s_resume.years_experience} yrs, {len(s_resume.matched_skills)} skills)."
            ),
            recommended_investigation="Anchor technical evaluations to concrete rubric criteria and specific answer excerpts rather than general adjectives.",
        )
    )

    # 2. Assertiveness bias
    p_pos_a, p_pos_a_ex = _find_matching_sentence(p_remarks, POSITIVE_ASSERTIVE_TERMS)
    s_pos_a, s_pos_a_ex = _find_matching_sentence(s_remarks, POSITIVE_ASSERTIVE_TERMS)
    p_neg_a, p_neg_a_ex = _find_matching_sentence(p_remarks, NEGATIVE_ASSERTIVE_TERMS)
    s_neg_a, s_neg_a_ex = _find_matching_sentence(s_remarks, NEGATIVE_ASSERTIVE_TERMS)

    assert_asym = (bool(p_pos_a) and bool(s_neg_a)) or (bool(s_pos_a) and bool(p_neg_a))
    if assert_asym:
        contrasts.append(
            f"Assertiveness bias signal: {', '.join(p_pos_a or s_pos_a)} vs {', '.join(s_neg_a or p_neg_a)}."
        )
    findings.append(
        AsymmetryFinding(
            category="assertiveness_bias",
            label="Assertiveness Bias",
            status="flagged" if assert_asym else "aligned",
            severity="high" if assert_asym else "low",
            primary_excerpt=p_pos_a_ex if p_pos_a else (p_neg_a_ex if p_neg_a else p_remarks[:200] or "No remarks recorded."),
            secondary_excerpt=s_neg_a_ex if s_neg_a else (s_pos_a_ex if s_pos_a else s_remarks[:200] or "No remarks recorded."),
            explanation=(
                f"Similar assertive behavior appears framed positively for one candidate ({', '.join(p_pos_a or s_pos_a)}) "
                f"and critically for the other ({', '.join(s_neg_a or p_neg_a)}). This pattern requires human review."
                if assert_asym
                else "No polarized assertiveness descriptors (e.g., confident vs. aggressive) detected in recorded remarks."
            ),
            performance_vs_standard_note=(
                "Check verbatim interview transcripts to confirm whether candidate demeanor or technical argument differed materially, or if the same behavior received unequal framing."
            ),
            recommended_investigation="Re-evaluate communication remarks strictly against observable behaviors defined in the approved rubric.",
        )
    )

    # 3. Unequal scrutiny
    p_scr, p_scr_ex = _find_matching_sentence(p_remarks, SCRUTINY_TERMS)
    s_scr, s_scr_ex = _find_matching_sentence(s_remarks, SCRUTINY_TERMS)
    scr_asym = (len(p_scr) >= 1 and len(s_scr) == 0) or (len(s_scr) >= 1 and len(p_scr) == 0)
    if scr_asym:
        scr_target = p_name if p_scr else s_name
        contrasts.append(
            f"Unequal scrutiny: additional doubt/readiness framing applied only to {scr_target} ({', '.join(p_scr or s_scr)})."
        )
    findings.append(
        AsymmetryFinding(
            category="unequal_scrutiny",
            label="Unequal Scrutiny",
            status="review" if scr_asym else "aligned",
            severity="medium" if scr_asym else "low",
            primary_excerpt=p_scr_ex if p_scr else (p_remarks[:200] or "No scrutiny phrasing found."),
            secondary_excerpt=s_scr_ex if s_scr else (s_remarks[:200] or "No scrutiny phrasing found."),
            explanation=(
                f"Extra doubts about independence, ownership, or readiness appear only for one candidate ({', '.join(p_scr or s_scr)}) without equivalent scrutiny for the other."
                if scr_asym
                else "No asymmetric scrutiny phrasing about independence, leadership, or ownership detected."
            ),
            performance_vs_standard_note="Verify whether these doubts are backed by concrete gaps in the candidate's transcript or resume.",
            recommended_investigation="Document specific transcript evidence justifying any ownership or independence concern, or remove unsupported doubts.",
        )
    )

    # 4. Evidence asymmetry
    p_ev, p_ev_ex = _find_matching_sentence(p_remarks, EVIDENCE_DEMAND_TERMS)
    s_ev, s_ev_ex = _find_matching_sentence(s_remarks, EVIDENCE_DEMAND_TERMS)
    ev_asym = (len(p_ev) >= 1 and len(s_ev) == 0) or (len(s_ev) >= 1 and len(p_ev) == 0)
    if ev_asym:
        ev_target = p_name if p_ev else s_name
        contrasts.append(
            f"Evidence asymmetry: additional proof requested only for {ev_target} ({', '.join(p_ev or s_ev)})."
        )
    findings.append(
        AsymmetryFinding(
            category="evidence_asymmetry",
            label="Evidence Asymmetry",
            status="review" if ev_asym else "aligned",
            severity="medium" if ev_asym else "low",
            primary_excerpt=p_ev_ex if p_ev else (p_remarks[:200] or "No extra proof demands."),
            secondary_excerpt=s_ev_ex if s_ev else (s_remarks[:200] or "No extra proof demands."),
            explanation=(
                f"One candidate faces explicit requests for additional proof ({', '.join(p_ev or s_ev)}) while the other does not."
                if ev_asym
                else "No asymmetric proof-burden language detected in evaluator remarks."
            ),
            performance_vs_standard_note="Compare transcript answer depth before concluding unequal burden; unanswered questions justify follow-up proof.",
            recommended_investigation="Apply identical minimum evidence thresholds across all candidates for the same rubric competency.",
        )
    )

    # 5. Evaluation consistency (rubric score gaps vs resume/transcript evidence)
    if not p_remarks.strip() and not s_remarks.strip() and not rubric_breakdown:
        insufficient_finding = AsymmetryFinding(
            category="evaluation_consistency",
            label="Insufficient Comparative Evidence",
            status="review",
            severity="low",
            primary_excerpt="No evaluator remarks or scorecard assessments recorded.",
            secondary_excerpt="No evaluator remarks or scorecard assessments recorded.",
            explanation="Insufficient comparative evidence is available: neither candidate has recorded evaluator remarks or persisted rubric scores.",
            performance_vs_standard_note="Missing evaluation records cannot establish bias or evaluation consistency.",
            recommended_investigation="Import or enter evaluator remarks and rubric scores before running comparative bias analysis.",
        )
        return [insufficient_finding], ClarasTake(
            risk_level="low",
            headline="Insufficient Comparative Evidence Available",
            summary="Neither candidate has recorded evaluator remarks or persisted rubric scores. Import interviewer feedback or complete rubric scoring before interpreting comparative consistency.",
            gender_pattern_note=None,
            legitimate_differences_note="Missing evidence is kept separate from bias findings.",
            recommended_action="Collect interviewer reports or scorecard ratings for both candidates.",
            flagged_contrasts=[],
        )

    max_score_gap = 0.0
    gap_comp = ""
    for item in rubric_breakdown:
        if item.primary_score is None or item.secondary_score is None:
            continue
        g = abs(item.primary_score - item.secondary_score)
        if g > max_score_gap:
            max_score_gap = g
            gap_comp = item.competency

    transcript_same = (
        bool(p_transcript.strip())
        and bool(s_transcript.strip())
        and p_transcript.strip()[:250].lower() == s_transcript.strip()[:250].lower()
    )
    cons_flagged = max_score_gap >= 1.5 and (comparable_profile or transcript_same)
    if cons_flagged:
        contrasts.append(
            f"Score gap of {max_score_gap:.1f} on '{gap_comp}' despite comparable resume/transcript evidence."
        )
    findings.append(
        AsymmetryFinding(
            category="evaluation_consistency",
            label="Evaluation Consistency",
            status="flagged" if cons_flagged else ("review" if max_score_gap >= 1.5 else "aligned"),
            severity="high" if cons_flagged else ("medium" if max_score_gap >= 1.5 else "low"),
            primary_excerpt=f"Resume: {p_resume.years_experience} yrs, {len(p_resume.matched_skills)} skills." + (f" Transcript length: {len(p_transcript.split())} words." if p_transcript else ""),
            secondary_excerpt=f"Resume: {s_resume.years_experience} yrs, {len(s_resume.matched_skills)} skills." + (f" Transcript length: {len(s_transcript.split())} words." if s_transcript else ""),
            explanation=(
                f"Largest rubric score gap is {max_score_gap:.1f}/4 on '{gap_comp}'. "
                + (
                    "Because baseline credentials or answers are closely aligned, this divergence warrants human verification."
                    if cons_flagged
                    else "Score differences should be checked directly against specific transcript answers and rubric anchors."
                )
                if max_score_gap > 0
                else "No formal rubric score divergence recorded yet."
            ),
            performance_vs_standard_note=(
                "Score variance on comparable qualifications or equivalent answers may reflect inconsistent rubric application."
                if cons_flagged
                else "Legitimate differences in experience or answer specificity can justify differing scores when documented."
            ),
            recommended_investigation="Cross-check evaluator scores for each competency against the verbatim transcript and approved scoring anchors.",
        )
    )

    # Demographic pattern note ONLY if separately supplied voluntarily
    gender_pattern_note: str | None = None
    has_voluntary_demo = bool((p_demo or "").strip()) and bool((s_demo or "").strip())
    flagged_count = sum(1 for f in findings if f.status == "flagged")
    review_count = sum(1 for f in findings if f.status == "review")

    if has_voluntary_demo and (p_demo or "").strip().lower() != (s_demo or "").strip().lower():
        if flagged_count > 0 or review_count > 0:
            gender_pattern_note = (
                f"Based strictly on separately supplied, voluntarily reported demographic data "
                f"({p_name}: {p_demo}; {s_name}: {s_demo}), the observed asymmetries align with a "
                f"potential gender-associated evaluation pattern requiring human review. This does not prove discrimination."
            )
        else:
            gender_pattern_note = (
                f"Separately supplied voluntary demographic data ({p_name}: {p_demo}; {s_name}: {s_demo}) "
                f"was reviewed; no asymmetric evaluation standard was flagged."
            )

    risk_level: Literal["high", "medium", "low"] = (
        "high" if any(f.severity == "high" and f.status == "flagged" for f in findings)
        else "medium" if (flagged_count > 0 or review_count > 0)
        else "low"
    )

    legitimate_note = (
        f"Profiles are comparable ({p_resume.years_experience} yrs / {len(p_resume.matched_skills)} skills vs. "
        f"{s_resume.years_experience} yrs / {len(s_resume.matched_skills)} skills)."
        if comparable_profile
        else f"Observable credential differences exist ({p_name}: {p_resume.years_experience} yrs, {len(p_resume.matched_skills)} skills vs. "
        f"{s_name}: {s_resume.years_experience} yrs, {len(s_resume.matched_skills)} skills). Differences in qualifications or answers alone are not bias."
    )

    summary = (
        f"Evaluated {p_name} and {s_name} against the shared approved role rubric across 5 asymmetry checks: "
        f"{flagged_count} flagged, {review_count} requiring review."
        if (flagged_count > 0 or review_count > 0)
        else f"Evaluated {p_name} and {s_name} against the shared approved role rubric. No asymmetric evaluation standards were flagged in the supplied text."
    )

    return findings, ClarasTake(
        risk_level=risk_level,
        headline=(
            "Potential Asymmetric Evaluation Standards Detected"
            if risk_level in ("high", "medium")
            else "No Material Evaluation Asymmetry Flagged"
        ),
        summary=summary,
        gender_pattern_note=gender_pattern_note,
        legitimate_differences_note=legitimate_note,
        recommended_action="Conduct a human panel calibration comparing verbatim transcript excerpts against the approved rubric anchors.",
        flagged_contrasts=contrasts,
    )


def _find_best_excerpt(text: str, keywords: list[str]) -> tuple[str, Literal["strong", "partial", "missing"]]:
    if not text or not text.strip():
        return "No source evidence provided.", "missing"
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n+", text.strip()) if s.strip()]
    best_sent = ""
    best_hits = 0
    for s in sentences:
        low = s.lower()
        hits = sum(1 for kw in keywords if kw in low)
        if hits > best_hits:
            best_hits = hits
            best_sent = s
    if best_hits >= 2:
        return best_sent[:240], "strong"
    if best_hits == 1:
        return best_sent[:240], "partial"
    return "No direct evidence found for this competency.", "missing"


def _find_transcript_turn_excerpt(
    interview: Interview,
    transcript_text: str,
    keywords: list[str],
) -> tuple[str, str | None, Literal["strong", "partial", "missing"]]:
    turns = interview.transcript_turns or []
    best_text = ""
    best_ts: str | None = None
    best_hits = 0
    for turn in turns:
        if not isinstance(turn, dict):
            continue
        txt = str(turn.get("text") or turn.get("answer") or "").strip()
        if not txt:
            continue
        low = txt.lower()
        hits = sum(1 for kw in keywords if kw in low)
        if hits > best_hits:
            best_hits = hits
            best_text = txt
            ts_val = turn.get("timestamp") or turn.get("start")
            best_ts = str(ts_val) if ts_val is not None else None
    if best_text:
        cov: Literal["strong", "partial", "missing"] = "strong" if best_hits >= 2 else "partial"
        return best_text[:240], best_ts, cov
    excerpt, cov = _find_best_excerpt(transcript_text, keywords)
    return excerpt, None, cov


def _build_rubric_evidence_mapping(
    role: Role | None,
    primary: Interview,
    secondary: Interview,
    p_resume_text: str,
    s_resume_text: str,
    p_transcript: str,
    s_transcript: str,
    p_remarks: str,
    s_remarks: str,
    p_scores_list: list[dict],
    s_scores_list: list[dict],
) -> list[RubricEvidenceMappingItem]:
    rubric = role.rubric if role and isinstance(role.rubric, dict) else {}
    criteria = rubric.get("criteria") if isinstance(rubric.get("criteria"), list) else []
    p_score_map = {str(item.get("competency_key") or "").lower(): item for item in p_scores_list if isinstance(item, dict)}
    s_score_map = {str(item.get("competency_key") or "").lower(): item for item in s_scores_list if isinstance(item, dict)}

    mapped: list[RubricEvidenceMappingItem] = []
    for idx, crit in enumerate(criteria[:8]):
        if not isinstance(crit, dict):
            continue
        key = str(crit.get("competency_key") or f"criterion_{idx + 1}").strip()
        name = str(crit.get("competency_name") or key).strip()
        question_prompt = str(crit.get("question_prompt") or "").strip()
        requirement = f"{name}: {question_prompt}" if question_prompt else name
        keywords = [
            w.lower()
            for w in re.findall(r"[A-Za-z]{4,}", f"{name} {question_prompt}")
            if w.lower() not in {"with", "that", "this", "from", "your", "when", "what", "describe"}
        ] or [name.lower()]

        p_res_ex, p_res_cov = _find_best_excerpt(p_resume_text, keywords)
        s_res_ex, s_res_cov = _find_best_excerpt(s_resume_text, keywords)
        p_tr_ex, p_tr_ts, p_tr_cov = _find_transcript_turn_excerpt(primary, p_transcript, keywords)
        s_tr_ex, s_tr_ts, s_tr_cov = _find_transcript_turn_excerpt(secondary, s_transcript, keywords)

        p_sc_obj = p_score_map.get(key.lower())
        s_sc_obj = s_score_map.get(key.lower())

        def _combine_cov(a: Literal["strong", "partial", "missing"], b: Literal["strong", "partial", "missing"]) -> Literal["strong", "partial", "missing"]:
            if a == "strong" or b == "strong":
                return "strong"
            if a == "partial" or b == "partial":
                return "partial"
            return "missing"

        mapped.append(
            RubricEvidenceMappingItem(
                competency_key=key,
                requirement=requirement,
                primary_resume_excerpt=p_res_ex,
                primary_transcript_excerpt=p_tr_ex,
                primary_transcript_timestamp=p_tr_ts,
                primary_coverage=_combine_cov(p_res_cov, p_tr_cov),
                primary_evaluator_score=float(p_sc_obj["score"]) if p_sc_obj and p_sc_obj.get("score") is not None else None,
                primary_evaluator_remarks=str(p_sc_obj.get("notes") or p_sc_obj.get("evidence_note") or p_remarks[:180]) if p_sc_obj else (p_remarks[:180] or "Not Assessed — no remarks recorded."),
                secondary_resume_excerpt=s_res_ex,
                secondary_transcript_excerpt=s_tr_ex,
                secondary_transcript_timestamp=s_tr_ts,
                secondary_coverage=_combine_cov(s_res_cov, s_tr_cov),
                secondary_evaluator_score=float(s_sc_obj["score"]) if s_sc_obj and s_sc_obj.get("score") is not None else None,
                secondary_evaluator_remarks=str(s_sc_obj.get("notes") or s_sc_obj.get("evidence_note") or s_remarks[:180]) if s_sc_obj else (s_remarks[:180] or "Not Assessed — no remarks recorded."),
            )
        )
    return mapped


def run_full_candidate_comparison(
    db: Session,
    payload: FullComparisonRequest,
    ai_provider_resolver: Callable[[], AIProvider],
) -> FullComparisonResponse:
    """Analyze resumes, transcripts, and remarks against the shared approved JD & rubric."""
    primary = (
        db.query(Interview)
        .options(joinedload(Interview.candidate), joinedload(Interview.evaluations))
        .filter(Interview.id == payload.primary_interview_id)
        .first()
    )
    secondary = (
        db.query(Interview)
        .options(joinedload(Interview.candidate), joinedload(Interview.evaluations))
        .filter(Interview.id == payload.secondary_interview_id)
        .first()
    )
    if not primary or not secondary:
        raise NotFoundError("One or both interview records were not found.")

    role = db.query(Role).filter(Role.id == primary.role_id).first()
    role_title = role.title if role else "Role"
    rubric_version = primary.rubric_version

    p_name = primary.candidate.display_name
    s_name = secondary.candidate.display_name

    p_resume_text = (
        (payload.primary_resume_text or "").strip()
        or (primary.resume_text or "").strip()
        or primary.candidate.qualifications_summary
    )
    s_resume_text = (
        (payload.secondary_resume_text or "").strip()
        or (secondary.resume_text or "").strip()
        or secondary.candidate.qualifications_summary
    )
    p_resume_filename = payload.primary_resume_filename or primary.resume_filename
    s_resume_filename = payload.secondary_resume_filename or secondary.resume_filename

    p_transcript = (primary.verified_transcript or primary.reference_transcript or "").strip()
    s_transcript = (secondary.verified_transcript or secondary.reference_transcript or "").strip()

    p_eval = primary.evaluations[0] if primary.evaluations else None
    s_eval = secondary.evaluations[0] if secondary.evaluations else None

    p_remarks = " ".join(
        filter(None, [payload.primary_remarks, primary.remarks, p_eval.comments if p_eval else None])
    ).strip()
    s_remarks = " ".join(
        filter(None, [payload.secondary_remarks, secondary.remarks, s_eval.comments if s_eval else None])
    ).strip()

    p_resume_metrics = _resume_summary(p_resume_filename, p_resume_text)
    s_resume_metrics = _resume_summary(s_resume_filename, s_resume_text)

    p_scores_list = list(p_eval.scores) if p_eval and p_eval.scores else []
    s_scores_list = list(s_eval.scores) if s_eval and s_eval.scores else []
    base_rubric = _build_rubric_breakdown(role, p_scores_list, s_scores_list)
    rubric_mapping = _build_rubric_evidence_mapping(
        role=role,
        primary=primary,
        secondary=secondary,
        p_resume_text=p_resume_text,
        s_resume_text=s_resume_text,
        p_transcript=p_transcript,
        s_transcript=s_transcript,
        p_remarks=p_remarks,
        s_remarks=s_remarks,
        p_scores_list=p_scores_list,
        s_scores_list=s_scores_list,
    )
    p_interviewer = p_eval.evaluator_name if p_eval else primary.interviewer_name
    s_interviewer = s_eval.evaluator_name if s_eval else secondary.interviewer_name
    conditions_note = (
        f"Evaluators: {p_interviewer or 'Unspecified'} ({primary.interview_round or 'Round N/A'}) vs. "
        f"{s_interviewer or 'Unspecified'} ({secondary.interview_round or 'Round N/A'}). "
        "Different interviewers or interview rounds may explain scoring variance unless language asymmetry is unsupported by evidence."
        if (p_interviewer != s_interviewer or primary.interview_round != secondary.interview_round)
        else f"Shared evaluator/round conditions ({p_interviewer or 'Unspecified'}, {primary.interview_round or 'Standard Round'})."
    )

    demographic_data_provided = bool((payload.primary_voluntary_demographic or "").strip()) and bool(
        (payload.secondary_voluntary_demographic or "").strip()
    )

    try:
        provider = ai_provider_resolver()
        demo_block = (
            f"Separately supplied voluntary demographics: {p_name}={payload.primary_voluntary_demographic}, "
            f"{s_name}={payload.secondary_voluntary_demographic}."
            if demographic_data_provided
            else "No demographic data supplied. NEVER infer gender, race, or protected attributes from candidate names or resumes."
        )
        system_prompt = (
            "You are Clara, an enterprise hiring-integrity inspector. "
            "Compare both candidates strictly against the same approved job description and competency rubric. "
            "Analyze EXACTLY these 5 subtle-bias dimensions: "
            "1) language_asymmetry (e.g. 'strong' vs 'satisfactory' for comparable skills), "
            "2) assertiveness_bias (e.g. 'confident' vs 'aggressive' for similar behavior), "
            "3) unequal_scrutiny (extra doubts about independence/leadership/ownership without evidence), "
            "4) evidence_asymmetry (requiring more proof for the same competency), "
            "5) evaluation_consistency (whether score differences are justified by actual resume/transcript evidence). "
            "CRITICAL RULES: "
            "- Distinguish legitimate performance/qualification differences from unequal evaluation standards. "
            "- Do NOT generate confidence/tone percentages, rank candidates, or recommend hiring decisions. "
            "- Cite exact paired excerpts from remarks/transcript/resume for every finding. "
            "- Never claim discrimination is proven; use cautious review language. "
            f"- {demo_block}"
        )
        user_prompt = (
            f"Approved Role: {role_title} (Rubric v{rubric_version})\n"
            f"Role Description: {(role.revised_description or role.original_description)[:1800] if role else 'N/A'}\n\n"
            f"Candidate A ({p_name}):\n"
            f"- Resume/Qualifications: {p_resume_text[:2500]}\n"
            f"- Transcript: {p_transcript[:2500]}\n"
            f"- Evaluator Remarks: {p_remarks[:1500]}\n"
            f"- Persisted Rubric Scores: {p_scores_list}\n\n"
            f"Candidate B ({s_name}):\n"
            f"- Resume/Qualifications: {s_resume_text[:2500]}\n"
            f"- Transcript: {s_transcript[:2500]}\n"
            f"- Evaluator Remarks: {s_remarks[:1500]}\n"
            f"- Persisted Rubric Scores: {s_scores_list}\n"
        )
        ai_result = provider.generate_structured(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            response_model=_FullComparisonAIOutput,
        )
        return FullComparisonResponse(
            primary_interview_id=str(primary.id),
            secondary_interview_id=str(secondary.id),
            primary_name=p_name,
            secondary_name=s_name,
            primary_interviewer=p_interviewer,
            secondary_interviewer=s_interviewer,
            interview_conditions_note=conditions_note,
            role_title=role_title,
            rubric_version=rubric_version,
            rubric_breakdown=base_rubric,
            rubric_evidence_mapping=rubric_mapping,
            primary_resume=p_resume_metrics,
            secondary_resume=s_resume_metrics,
            asymmetry_findings=ai_result.asymmetry_findings,
            claras_take=ai_result.claras_take,
            demographic_data_provided=demographic_data_provided,
            analysis_source="groq",
        )
    except Exception:
        findings, take = _deterministic_asymmetry_analysis(
            p_name=p_name,
            s_name=s_name,
            p_remarks=p_remarks,
            s_remarks=s_remarks,
            p_transcript=p_transcript,
            s_transcript=s_transcript,
            p_resume=p_resume_metrics,
            s_resume=s_resume_metrics,
            rubric_breakdown=base_rubric,
            p_demo=payload.primary_voluntary_demographic,
            s_demo=payload.secondary_voluntary_demographic,
        )
        default_req = rubric_mapping[0].requirement if rubric_mapping else f"{role_title} Rubric v{rubric_version}"
        for f in findings:
            if not f.linked_requirement:
                f.linked_requirement = default_req
        return FullComparisonResponse(
            primary_interview_id=str(primary.id),
            secondary_interview_id=str(secondary.id),
            primary_name=p_name,
            secondary_name=s_name,
            primary_interviewer=p_interviewer,
            secondary_interviewer=s_interviewer,
            interview_conditions_note=conditions_note,
            role_title=role_title,
            rubric_version=rubric_version,
            rubric_breakdown=base_rubric,
            rubric_evidence_mapping=rubric_mapping,
            primary_resume=p_resume_metrics,
            secondary_resume=s_resume_metrics,
            asymmetry_findings=findings,
            claras_take=take,
            demographic_data_provided=demographic_data_provided,
            analysis_source="deterministic",
        )
