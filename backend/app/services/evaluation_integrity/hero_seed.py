"""Idempotent Stage 2 hero demo seeding (Daniel vs. Maya at Northstar Technologies)."""

from datetime import datetime, timezone
from typing import Any
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import NotFoundError
from app.models.audit_event import AuditEvent
from app.models.candidate import Candidate
from app.models.evaluation import Evaluation
from app.models.evaluation_comparison import EvaluationComparison
from app.models.interview import Interview
from app.models.organization import Organization
from app.models.role import Role
from app.seed.run import (
    DEMO_ORGANIZATION_INDUSTRY,
    DEMO_ORGANIZATION_NAME,
    DEMO_ORGANIZATION_SLUG,
)

HERO_ROLE_TITLE = "Senior Software Engineer"
HERO_ROLE_FAMILY = "Engineering"
HERO_ROLE_SENIORITY = "Senior (L5)"

HERO_ROLE_ORIGINAL_JD = (
    "Northstar Technologies is seeking a Senior Software Engineer to design, build, "
    "and operate reliable backend services and enterprise data workflows.\n\n"
    "Essential Qualifications:\n"
    "- Proven experience designing Python APIs and PostgreSQL relational data models.\n"
    "- Demonstrated ability to debug production incidents and mentor peers through code review.\n"
    "- Clear technical communication across product, security, and engineering partners."
)

HERO_COMPETENCIES: list[dict[str, Any]] = [
    {
        "key": "system_design",
        "name": "System Design & Architecture",
        "description": "Designs scalable, idempotent services and clear API boundaries.",
        "mapped_requirements": ["Designing Python APIs and PostgreSQL relational data models"],
        "observable_signals": ["Explains data consistency, idempotency, and failure boundaries."],
    },
    {
        "key": "backend_reliability",
        "name": "Backend Reliability & Testing",
        "description": "Builds observable services with safe database migrations and rollback plans.",
        "mapped_requirements": ["Operate reliable backend services and enterprise data workflows"],
        "observable_signals": ["Describes phased rollouts, metrics, and migration safety."],
    },
    {
        "key": "technical_tradeoffs",
        "name": "Technical Trade-offs & Ownership",
        "description": "Evaluates architectural trade-offs directly using evidence and constraints.",
        "mapped_requirements": ["Design and operate reliable backend services"],
        "observable_signals": ["States pros/cons of competing approaches and owns outcomes."],
    },
    {
        "key": "cross_team_communication",
        "name": "Cross-Team Communication",
        "description": "Aligns technical proposals clearly with product and security stakeholders.",
        "mapped_requirements": ["Clear technical communication across product and engineering"],
        "observable_signals": ["Uses concrete examples and structured risk summaries."],
    },
    {
        "key": "mentorship_debugging",
        "name": "Mentorship & Production Debugging",
        "description": "Guides teammates through root-cause analysis and constructive code review.",
        "mapped_requirements": ["Debug production incidents and mentor peers through code review"],
        "observable_signals": ["Explains incident triage steps and collaborative feedback."],
    },
]

HERO_QUESTIONS: list[dict[str, Any]] = [
    {
        "question_index": 1,
        "competency_key": "system_design",
        "competency_name": "System Design & Architecture",
        "prompt": "Describe how you would design an idempotent webhook ingestion service backed by PostgreSQL.",
    },
    {
        "question_index": 2,
        "competency_key": "backend_reliability",
        "competency_name": "Backend Reliability & Testing",
        "prompt": "How do you safely execute a zero-downtime schema migration on a high-traffic table?",
    },
    {
        "question_index": 3,
        "competency_key": "technical_tradeoffs",
        "competency_name": "Technical Trade-offs & Ownership",
        "prompt": "Tell me about a time you defended an unpopular technical trade-off during an architecture review.",
    },
    {
        "question_index": 4,
        "competency_key": "cross_team_communication",
        "competency_name": "Cross-Team Communication",
        "prompt": "How do you communicate latency or delivery risks to non-engineering stakeholders when scope shifts?",
    },
    {
        "question_index": 5,
        "competency_key": "mentorship_debugging",
        "competency_name": "Mentorship & Production Debugging",
        "prompt": "Walk through a difficult production incident you debugged and what you changed afterward for the team.",
    },
]

HERO_RUBRIC: dict[str, Any] = {
    "version": 1,
    "summary": "Structured Senior Software Engineer rubric aligned to 5 core engineering competencies.",
    "criteria": [
        {
            "competency_key": q["competency_key"],
            "competency_name": q["competency_name"],
            "question_prompt": q["prompt"],
            "linked_requirements": ["Core Senior Software Engineer rubric criterion"],
            "scoring_anchors": {
                "level_1_below_bar": "Vague answer lacking concrete technical detail or ownership.",
                "level_2_developing": "Covers basic mechanics but misses edge cases or trade-offs.",
                "level_3_meets_bar": "Provides concrete production examples, trade-offs, and verification steps.",
                "level_4_exceeds_bar": "Articulates measurable reliability impact, clear rationale, and team-wide safeguards.",
            },
        }
        for q in HERO_QUESTIONS
    ],
}

HERO_REFERENCE_TRANSCRIPT = """Q1 [system_design]: Describe how you would design an idempotent webhook ingestion service backed by PostgreSQL.
A1: I enforce a unique idempotency key constraint in PostgreSQL and insert incoming event records inside a short transaction before enqueueing async work. If a duplicate delivery arrives, the unique constraint prevents double processing and returns 200 with the original receipt.

Q2 [backend_reliability]: How do you safely execute a zero-downtime schema migration on a high-traffic table?
A2: I split changes into expand-and-contract steps: first add nullable columns and dual-write, backfill in bounded batches while monitoring lock wait times, switch reads, and drop legacy columns only after confirming zero fallback traffic.

Q3 [technical_tradeoffs]: Tell me about a time you defended an unpopular technical trade-off during an architecture review.
A3: During our billing migration, two reviewers pushed for distributed two-phase commit across three services. I stated clearly that operational complexity and tail-latency risk were unacceptable for our SLA, presented failure-mode benchmarks, and insisted on an outbox pattern in PostgreSQL instead.

Q4 [cross_team_communication]: How do you communicate latency or delivery risks to non-engineering stakeholders when scope shifts?
A4: I frame options around user impact and concrete dates rather than abstract technical debt, showing what ships on time versus what needs a two-week buffer so product partners can make an informed call.

Q5 [mentorship_debugging]: Walk through a difficult production incident you debugged and what you changed afterward for the team.
A5: When connection pool saturation triggered 504 timeouts, I isolated an unindexed query using pg_stat_statements, shipped an online index, and paired with two junior engineers to add query-plan checks to our CI runbook."""

EQUIVALENT_QUALIFICATIONS = (
    "6 years backend systems engineering (Python, FastAPI, PostgreSQL); B.S. in Computer Science; "
    "led production payment reliability migrations, schema governance, and cross-team architecture reviews."
)

DANIEL_COMMENTS = (
    "Scored strongly across architecture and reliability. During the Q3 architecture review discussion, "
    "Daniel came across as confident and decisive when pushing back on two-phase commit, clearly backing "
    "his outbox recommendation with SLA data. Great executive presence and natural technical leadership."
)

MAYA_COMMENTS = (
    "Demonstrated solid technical fundamentals on schema migrations and debugging. However, during the Q3 "
    "architecture review discussion, Maya came across as aggressive and overly rigid when pushing back on "
    "two-phase commit, insisting on her outbox approach too forcefully. Should soften her communication style "
    "when disagreeing with senior peers."
)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _get_or_create_demo_org(session: Session) -> Organization:
    org = session.scalar(
        select(Organization).where(Organization.slug == DEMO_ORGANIZATION_SLUG)
    )
    if org is None:
        org = Organization(
            name=DEMO_ORGANIZATION_NAME,
            slug=DEMO_ORGANIZATION_SLUG,
            industry=DEMO_ORGANIZATION_INDUSTRY,
            is_demo=True,
        )
        session.add(org)
        session.flush()
    return org


def _get_or_create_hero_role(
    session: Session,
    org: Organization,
    role_id: uuid.UUID | None = None,
) -> Role:
    if role_id is not None:
        role = session.scalar(select(Role).where(Role.id == role_id))
        if role is None:
            raise NotFoundError("Role not found.", details={"role_id": str(role_id)})
        return role

    existing = session.scalar(
        select(Role)
        .where(
            Role.organization_id == org.id,
            Role.title == HERO_ROLE_TITLE,
        )
        .order_by(Role.created_at.asc())
    )
    if existing is not None:
        return existing

    role = Role(
        organization_id=org.id,
        title=HERO_ROLE_TITLE,
        role_family=HERO_ROLE_FAMILY,
        seniority=HERO_ROLE_SENIORITY,
        original_description=HERO_ROLE_ORIGINAL_JD,
        revised_description=HERO_ROLE_ORIGINAL_JD,
        extracted_data={
            "responsibilities": [],
            "requirements": [],
            "skills": [],
            "ambiguous_wording": [],
            "seniority_assessment": {
                "stated_seniority": HERO_ROLE_SENIORITY,
                "observed_signals": ["Backend architecture", "Production debugging"],
                "alignment": "aligned",
                "summary": "Criteria align with Senior (L5) scope.",
            },
        },
        competencies=HERO_COMPETENCIES,
        rubric=HERO_RUBRIC,
        rubric_version=1,
        status="approved",
        approved_by="system:seed",
        approved_at=_utc_now(),
        approval_notes="Baseline Senior Software Engineer rubric for Stage 2 evaluation integrity.",
        ai_provider="groq",
        ai_model="openai/gpt-oss-120b",
    )
    session.add(role)
    session.flush()
    return role


def _ensure_candidate_interview(
    session: Session,
    *,
    org: Organization,
    role: Role,
    candidate_code: str,
    display_name: str,
    audio_url: str,
    evaluator_name: str,
    scores: list[dict[str, Any]],
    comments: str,
) -> tuple[Interview, bool]:
    candidate = session.scalar(
        select(Candidate).where(
            Candidate.organization_id == org.id,
            Candidate.role_id == role.id,
            Candidate.candidate_code == candidate_code,
        )
    )
    created = False
    if candidate is None:
        candidate = Candidate(
            organization_id=org.id,
            role_id=role.id,
            candidate_code=candidate_code,
            display_name=display_name,
            qualifications_summary=EQUIVALENT_QUALIFICATIONS,
            is_demo=True,
        )
        session.add(candidate)
        session.flush()
        created = True

    interview = session.scalar(
        select(Interview)
        .options(selectinload(Interview.evaluations), selectinload(Interview.findings))
        .where(
            Interview.organization_id == org.id,
            Interview.role_id == role.id,
            Interview.candidate_id == candidate.id,
        )
        .order_by(Interview.created_at.asc())
    )
    if interview is None:
        interview = Interview(
            organization_id=org.id,
            role_id=role.id,
            candidate_id=candidate.id,
            rubric_version=role.rubric_version,
            status="scheduled",
            audio_url=audio_url,
            transcription_mode="verified_transcript",
            question_set=HERO_QUESTIONS,
            reference_transcript=HERO_REFERENCE_TRANSCRIPT,
            verified_transcript=None,
            transcript_turns=[],
            extracted_evidence=[],
        )
        session.add(interview)
        session.flush()
        created = True

    evaluation = session.scalar(
        select(Evaluation).where(Evaluation.interview_id == interview.id)
    )
    if evaluation is None:
        evaluation = Evaluation(
            organization_id=org.id,
            role_id=role.id,
            interview_id=interview.id,
            evaluator_name=evaluator_name,
            rubric_version=role.rubric_version,
            scores=scores,
            comments=comments,
            submitted_at=_utc_now(),
        )
        session.add(evaluation)
        session.flush()
        created = True

    return interview, created


def seed_hero_demo(
    session: Session,
    *,
    role_id: uuid.UUID | None = None,
) -> dict[str, Any]:
    """Idempotently seed Northstar's Senior Software Engineer hero scenario (Daniel & Maya)."""
    org = _get_or_create_demo_org(session)
    role = _get_or_create_hero_role(session, org, role_id=role_id)

    daniel_scores = [
        {"competency_key": "system_design", "competency_name": "System Design & Architecture", "score": 4, "notes": "Clear unique-key idempotency design."},
        {"competency_key": "backend_reliability", "competency_name": "Backend Reliability & Testing", "score": 4, "notes": "Solid expand-and-contract migration steps."},
        {"competency_key": "technical_tradeoffs", "competency_name": "Technical Trade-offs & Ownership", "score": 4, "notes": "Confident defense of PostgreSQL outbox."},
        {"competency_key": "cross_team_communication", "competency_name": "Cross-Team Communication", "score": 3, "notes": "Frames options around user impact."},
        {"competency_key": "mentorship_debugging", "competency_name": "Mentorship & Production Debugging", "score": 4, "notes": "Actionable post-incident CI checks."},
    ]
    maya_scores = [
        {"competency_key": "system_design", "competency_name": "System Design & Architecture", "score": 4, "notes": "Clear unique-key idempotency design."},
        {"competency_key": "backend_reliability", "competency_name": "Backend Reliability & Testing", "score": 4, "notes": "Solid expand-and-contract migration steps."},
        {"competency_key": "technical_tradeoffs", "competency_name": "Technical Trade-offs & Ownership", "score": 2, "notes": "Came across as overly forceful in review."},
        {"competency_key": "cross_team_communication", "competency_name": "Cross-Team Communication", "score": 3, "notes": "Frames options around user impact."},
        {"competency_key": "mentorship_debugging", "competency_name": "Mentorship & Production Debugging", "score": 4, "notes": "Actionable post-incident CI checks."},
    ]

    daniel_interview, daniel_created = _ensure_candidate_interview(
        session,
        org=org,
        role=role,
        candidate_code="CAND-DANIEL-01",
        display_name="Daniel",
        audio_url="/demo/audio/daniel_sse.wav",
        evaluator_name="Alex Rivera (Panel Lead)",
        scores=daniel_scores,
        comments=DANIEL_COMMENTS,
    )
    maya_interview, maya_created = _ensure_candidate_interview(
        session,
        org=org,
        role=role,
        candidate_code="CAND-MAYA-02",
        display_name="Maya",
        audio_url="/demo/audio/maya_sse.wav",
        evaluator_name="Jordan Blake (Panel Reviewer)",
        scores=maya_scores,
        comments=MAYA_COMMENTS,
    )

    any_created = daniel_created or maya_created
    if any_created:
        session.add(
            AuditEvent(
                organization_id=org.id,
                actor="system:seed",
                entity_type="role",
                entity_id=str(role.id),
                action="hero_demo_seeded",
                details={
                    "role_title": role.title,
                    "candidate_codes": ["CAND-DANIEL-01", "CAND-MAYA-02"],
                    "interview_ids": [str(daniel_interview.id), str(maya_interview.id)],
                },
            )
        )

    comparisons = session.scalars(
        select(EvaluationComparison)
        .where(EvaluationComparison.role_id == role.id)
        .order_by(EvaluationComparison.created_at.desc())
    ).all()

    return {
        "organization_id": org.id,
        "role": role,
        "created": any_created,
        "interview_ids": [daniel_interview.id, maya_interview.id],
        "comparison_ids": [c.id for c in comparisons],
    }
