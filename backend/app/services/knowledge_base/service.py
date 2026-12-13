"""Northstar Technologies Knowledge Base & hybrid lexical+vector RAG service."""

from __future__ import annotations

import hashlib
import math
import re
from typing import Any
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError, ValidationError
from app.models.audit_event import AuditEvent
from app.models.knowledge_base import KnowledgeChunk, KnowledgeDocument
from app.models.organization import Organization
from app.seed.run import (
    DEMO_ORGANIZATION_INDUSTRY,
    DEMO_ORGANIZATION_NAME,
    DEMO_ORGANIZATION_SLUG,
)

EMBEDDING_DIM = 96

NORTHSTAR_KB_DOCUMENTS: list[dict[str, Any]] = [
    {
        "title": "Northstar Technologies — Company Profile & Organizational Structure",
        "doc_type": "company_profile",
        "category": "organization",
        "source_filename": "northstar-company-profile.md",
        "source_reference": "Northstar Policy Manual §1.1 (Synthetic Demo)",
        "content": (
            "SYNTHETIC COMPANY KNOWLEDGE BASE (Northstar Technologies — Demonstration Data). "
            "Northstar Technologies is a mid-sized enterprise technology company operating across "
            "Bengaluru, Delhi NCR, Hyderabad, and Pune. The organization is structured into four "
            "primary divisions: Engineering, Product & Design, People & Operations, and Commercial "
            "& Customer Operations."
        ),
    },
    {
        "title": "Northstar Technologies — Departments, Job Families & Job-Level Definitions",
        "doc_type": "departments_and_levels",
        "category": "organization",
        "source_filename": "northstar-departments-and-levels.md",
        "source_reference": "Northstar Policy Manual §1.2 (Synthetic Demo)",
        "content": (
            "SYNTHETIC COMPANY KNOWLEDGE BASE (Northstar Technologies — Demonstration Data). "
            "Departments include Engineering (Software Engineering, Data Engineering, Platform & SRE), "
            "Product & Design (Product Management, Product Design), People & Operations (Talent, HR, Finance), "
            "and Commercial & Customer Operations (Enterprise Sales, Customer Success). "
            "Job levels span L1 (Entry / Associate), L2 (Associate / Junior IC), L3 (Mid-level IC), "
            "L4 (Senior IC), L5 (Lead / First-line Manager), L6 (Director / Senior Manager), and "
            "L7+ (VP & Executive Leadership). Manager and leadership roles begin at L5+."
        ),
    },
    {
        "title": "Northstar Technologies — Leadership & Reporting Hierarchy",
        "doc_type": "hierarchy",
        "category": "leadership",
        "source_filename": "northstar-leadership-hierarchy.md",
        "source_reference": "Northstar Policy Manual §1.3 (Synthetic Demo)",
        "content": (
            "SYNTHETIC COMPANY KNOWLEDGE BASE (Northstar Technologies — Demonstration Data). "
            "Individual contributors (L1–L4) report to L5 Engineering/Functional Managers or Leads. "
            "L5 Managers report to L6 Directors, who oversee multi-team roadmaps, hiring calibrations, "
            "and compensation band reviews. L7 VPs report to the Executive Leadership Team (C-Suite). "
            "Every employee master roster record links to an assigned manager_id for span-of-control "
            "and leadership pipeline tracking."
        ),
    },
    {
        "title": "Northstar Technologies — Compensation & Salary-Band Policy",
        "doc_type": "compensation_band",
        "category": "compensation",
        "source_filename": "northstar-compensation-policy.md",
        "source_reference": "Northstar Compensation Charter §2.1 (Synthetic Demo)",
        "content": (
            "SYNTHETIC COMPANY KNOWLEDGE BASE (Northstar Technologies — Demonstration Data). "
            "Base compensation is anchored to structured salary grades (G1–G7+) and bands (B1–B7+). "
            "Compa-ratio measures an employee's base salary relative to the midpoint of their assigned "
            "salary band (target range 0.85 to 1.15). Variable compensation includes annual performance "
            "bonuses and equity/stock grants at senior levels (L4+). Raw mean/median pay gaps across "
            "the entire organization reflect level and job-family mix and must be separated from "
            "like-for-like comparisons within matching job family, level, and salary grade. Small "
            "cohorts below min_cohort_size=10 are suppressed to protect privacy and prevent noisy "
            "statistical claims."
        ),
    },
    {
        "title": "Northstar Technologies — Promotion & Career Progression Policy",
        "doc_type": "promotion_policy",
        "category": "progression",
        "source_filename": "northstar-promotion-policy.md",
        "source_reference": "Northstar Career Progression Policy §3.1 (Synthetic Demo)",
        "content": (
            "SYNTHETIC COMPANY KNOWLEDGE BASE (Northstar Technologies — Demonstration Data). "
            "Promotion cycles evaluate demonstrated impact against next-level rubric expectations, "
            "minimum time-in-role benchmarks (typically 1.5 to 2.5 years at L3–L5), and manager + "
            "cross-functional calibration. Promotion outcomes ('Promoted', 'Not Promoted', 'Declined', "
            "'Approved') are recorded in the Career Progression History ledger. Reviews monitor for "
            "the 'broken rung' transition from L4 Senior IC to L5 Manager and check whether employees "
            "with equivalent performance ratings ('Exceeds Expectations', 'Meets Expectations') "
            "receive consistent promotion outcomes."
        ),
    },
    {
        "title": "Northstar Technologies — Hiring & Interview Guidelines",
        "doc_type": "hiring_policy",
        "category": "hiring",
        "source_filename": "northstar-hiring-guidelines.md",
        "source_reference": "Northstar Talent Acquisition Standard §4.1 (Synthetic Demo)",
        "content": (
            "SYNTHETIC COMPANY KNOWLEDGE BASE (Northstar Technologies — Demonstration Data). "
            "Every open requisition must use an approved Job Description and a versioned Competency "
            "Rubric before candidate interviews begin. Job descriptions must separate essential "
            "qualifications from preferred qualifications and avoid exclusionary or vague trait language. "
            "Structured interviews ask comparable questions across candidates for the same role and round."
        ),
    },
    {
        "title": "Northstar Technologies — Interviewer Scorecard Guidelines",
        "doc_type": "scorecard_guidelines",
        "category": "hiring",
        "source_filename": "northstar-scorecard-guidelines.md",
        "source_reference": "Northstar Evaluation Standard §4.2 (Synthetic Demo)",
        "content": (
            "SYNTHETIC COMPANY KNOWLEDGE BASE (Northstar Technologies — Demonstration Data). "
            "Interviewers score candidates on observable behavioral and technical anchors (1 to 4 scale: "
            "1=Insufficient Evidence, 2=Developing, 3=Meets Bar, 4=Exceeds Bar) or mark a competency "
            "'Not Assessed' if it was not covered. Scores must never be invented for unassessed criteria. "
            "Evaluators must ground remarks in specific interview or resume evidence and avoid unsupported "
            "personality labels or asymmetric scrutiny."
        ),
    },
    {
        "title": "Northstar Technologies — Inclusive Hiring & Fairness Governance Principles",
        "doc_type": "fairness_governance",
        "category": "governance",
        "source_filename": "northstar-fairness-governance.md",
        "source_reference": "Northstar Governance Charter §5.1 (Synthetic Demo)",
        "content": (
            "SYNTHETIC COMPANY KNOWLEDGE BASE (Northstar Technologies — Demonstration Data). "
            "Clara serves strictly as an evidence-grounded hiring-integrity and workforce-equity "
            "review layer. Clara never ranks, selects, or rejects candidates, never infers gender "
            "from names, voices, or appearance, and never declares unlawful discrimination from "
            "descriptive disparities. Voluntary demographic data is isolated from individual competence "
            "evaluations and used only in aggregate fairness analysis. All final hiring decisions "
            "and candidate-facing communications require explicit human reviewer approval and sign-off."
        ),
    },
]


def _tokenize(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", (text or "").lower())


def _hash_embed(text: str) -> list[float]:
    vec = [0.0] * EMBEDDING_DIM
    tokens = _tokenize(text)
    if not tokens:
        return vec
    for tok in tokens:
        digest = hashlib.sha256(tok.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:2], "big") % EMBEDDING_DIM
        sign = 1.0 if (digest[2] % 2 == 0) else -1.0
        vec[idx] += sign
    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [round(v / norm, 5) for v in vec]
    return vec


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    return sum(x * y for x, y in zip(a, b))


def _chunk_text(text: str, max_words: int = 120) -> list[str]:
    paragraphs = [p.strip() for p in re.split(r"\n{2,}", text.strip()) if p.strip()]
    chunks: list[str] = []
    for para in paragraphs:
        words = para.split()
        if len(words) <= max_words:
            chunks.append(para)
        else:
            for start in range(0, len(words), max_words):
                chunks.append(" ".join(words[start : start + max_words]))
    return chunks or ([text.strip()] if text.strip() else [])


def _get_or_create_org(db: Session) -> Organization:
    org = db.scalar(select(Organization).where(Organization.slug == DEMO_ORGANIZATION_SLUG))
    if org is None:
        org = Organization(
            name=DEMO_ORGANIZATION_NAME,
            slug=DEMO_ORGANIZATION_SLUG,
            industry=DEMO_ORGANIZATION_INDUSTRY,
            is_demo=True,
        )
        db.add(org)
        db.flush()
    return org


def ingest_knowledge_document(
    db: Session,
    *,
    organization_id: uuid.UUID,
    title: str,
    doc_type: str,
    content: str,
    source_filename: str | None = None,
    metadata: dict[str, Any] | None = None,
    is_synthetic: bool = False,
) -> KnowledgeDocument:
    cleaned = (content or "").strip()
    if not cleaned:
        raise ValidationError("Knowledge document content cannot be empty.")

    content_hash = hashlib.sha256(f"{title}::{doc_type}::{cleaned}".encode("utf-8")).hexdigest()
    existing = db.scalar(
        select(KnowledgeDocument).where(
            KnowledgeDocument.organization_id == organization_id,
            KnowledgeDocument.content_hash == content_hash,
            KnowledgeDocument.is_active.is_(True),
        )
    )
    if existing is not None:
        return existing

    doc = KnowledgeDocument(
        organization_id=organization_id,
        title=title.strip(),
        doc_type=doc_type.strip(),
        source_filename=source_filename,
        version=1,
        is_active=True,
        is_synthetic=is_synthetic,
        content_hash=content_hash,
        metadata_json=metadata or {},
    )
    db.add(doc)
    db.flush()

    for idx, chunk_str in enumerate(_chunk_text(cleaned)):
        db.add(
            KnowledgeChunk(
                document_id=doc.id,
                organization_id=organization_id,
                chunk_index=idx,
                section_heading=title.strip(),
                content=chunk_str,
                token_count=len(_tokenize(chunk_str)),
                embedding=_hash_embed(chunk_str),
            )
        )

    db.add(
        AuditEvent(
            organization_id=organization_id,
            actor="System",
            entity_type="knowledge_document",
            entity_id=str(doc.id),
            action="knowledge_document_ingested",
            details={"title": doc.title, "doc_type": doc.doc_type, "is_synthetic": is_synthetic},
        )
    )
    db.flush()
    return doc


def seed_northstar_knowledge_base(db: Session, organization_id: uuid.UUID | None = None) -> dict[str, Any]:
    org_id = organization_id or _get_or_create_org(db).id
    created_count = 0
    docs: list[KnowledgeDocument] = []
    for item in NORTHSTAR_KB_DOCUMENTS:
        content_hash = hashlib.sha256(
            f"{item['title']}::{item['doc_type']}::{item['content']}".encode("utf-8")
        ).hexdigest()
        existing = db.scalar(
            select(KnowledgeDocument).where(
                KnowledgeDocument.organization_id == org_id,
                KnowledgeDocument.content_hash == content_hash,
                KnowledgeDocument.is_active.is_(True),
            )
        )
        if existing is not None:
            docs.append(existing)
            continue
        doc = ingest_knowledge_document(
            db,
            organization_id=org_id,
            title=item["title"],
            doc_type=item["doc_type"],
            content=item["content"],
            source_filename=item.get("source_filename"),
            metadata={
                "category": item.get("category", item["doc_type"]),
                "source_reference": item.get("source_reference", item["title"]),
                "is_synthetic": True,
                "organization": "Northstar Technologies",
            },
            is_synthetic=True,
        )
        docs.append(doc)
        created_count += 1
    db.commit()
    return {"organization_id": str(org_id), "documents_total": len(docs), "created": created_count}


def list_knowledge_documents(db: Session, organization_id: uuid.UUID | None = None) -> list[KnowledgeDocument]:
    org_id = organization_id or _get_or_create_org(db).id
    return list(
        db.scalars(
            select(KnowledgeDocument)
            .where(
                KnowledgeDocument.organization_id == org_id,
                KnowledgeDocument.is_active.is_(True),
            )
            .order_by(KnowledgeDocument.created_at.desc())
        ).all()
    )


def delete_knowledge_document(db: Session, document_id: uuid.UUID) -> str:
    doc = db.get(KnowledgeDocument, document_id)
    if doc is None:
        raise NotFoundError("Knowledge document not found.")
    doc.is_active = False
    db.commit()
    return str(doc.id)


def search_knowledge_base(
    db: Session,
    *,
    query: str,
    organization_id: uuid.UUID | None = None,
    top_k: int = 5,
    doc_type: str | None = None,
) -> list[dict[str, Any]]:
    org_id = organization_id or _get_or_create_org(db).id
    # Auto-seed Northstar KB if empty so RAG always has company policy context
    existing_count = db.scalar(
        select(KnowledgeDocument.id).where(
            KnowledgeDocument.organization_id == org_id,
            KnowledgeDocument.is_active.is_(True),
        ).limit(1)
    )
    if existing_count is None:
        seed_northstar_knowledge_base(db, organization_id=org_id)

    stmt = (
        select(KnowledgeChunk, KnowledgeDocument)
        .join(KnowledgeDocument, KnowledgeChunk.document_id == KnowledgeDocument.id)
        .where(
            KnowledgeChunk.organization_id == org_id,
            KnowledgeDocument.is_active.is_(True),
        )
    )
    if doc_type:
        stmt = stmt.where(KnowledgeDocument.doc_type == doc_type)

    rows = db.execute(stmt).all()
    if not rows:
        return []

    q_tokens = set(_tokenize(query))
    q_vec = _hash_embed(query)

    scored: list[tuple[float, KnowledgeChunk, KnowledgeDocument]] = []
    for chunk, doc in rows:
        c_tokens = set(_tokenize(f"{doc.title} {chunk.section_heading or ''} {chunk.content}"))
        lexical = (len(q_tokens & c_tokens) / max(1, len(q_tokens))) if q_tokens else 0.0
        cosine = max(0.0, _cosine_similarity(q_vec, list(chunk.embedding or [])))
        score = round(0.65 * lexical + 0.35 * cosine, 4)
        scored.append((score, chunk, doc))

    scored.sort(key=lambda item: item[0], reverse=True)
    return [
        {
            "chunk_id": str(chunk.id),
            "document_id": str(doc.id),
            "title": doc.title,
            "doc_type": doc.doc_type,
            "category": (doc.metadata_json or {}).get("category", doc.doc_type),
            "source_reference": (doc.metadata_json or {}).get("source_reference", doc.title),
            "source_filename": doc.source_filename,
            "section_heading": chunk.section_heading,
            "content": chunk.content,
            "score": score,
            "is_synthetic": doc.is_synthetic,
        }
        for score, chunk, doc in scored[: max(1, top_k)]
    ]
