# Clara Synthetic Demo Data Specification

> **DISCLOSURE — SYNTHETIC DEMO DATA ONLY**  
> All organizations, job descriptions, candidates, interview transcripts, audio files, interviewer comments, employee compensation records, and hiring-funnel metrics in Clara are **100% synthetic demo data**. They exist solely to demonstrate the Clara Hiring-Integrity workflow and must never be represented as real-world findings, live HRIS records, or proof of unlawful conduct.

---

## 1. Foundation Tenant (Prompt 1)

Prompt 1 establishes the single-tenant demo organization and idempotent seed entry point (`python -m app.seed.run` from `backend/`):

- **Organization:**
  - `name`: `"Northstar Technologies"`
  - `slug`: `"northstar-technologies"`
  - `industry`: `"Enterprise Software"`
  - `is_demo`: `true`
- **Baseline Audit Event:**
  - `actor`: `"system:seed"`
  - `entity_type`: `"organization"`
  - `entity_id`: `<northstar_organization_id>`
  - `action`: `"seeded"`
  - `details`: `{"slug": "northstar-technologies", "demo_mode": true}`

Running `python -m app.seed.run` repeatedly must leave exactly one `Northstar Technologies` organization row and must not create duplicate baseline seed audit events.

---

## 2. Planned Domain Synthetic Dataset (Prompts 2–5)

Per `AGENT.md` Section 6, the full Northstar Technologies dataset will be seeded deterministically in subsequent stages using fixed random seeds so demo values remain stable across resets:

### 2.1 Stage 1 — Role Integrity (Prompt 2)
- **Primary Role:** `Senior Software Engineer` (plus optional secondary sample roles for variety).
- **Content:** A realistic synthetic job description containing intentional audit targets—vague phrasing (e.g., subjective traits without observable criteria), duplicated requirements, and inflated/weakly justified prerequisites—alongside valid core engineering competencies.
- **Purpose:** Demonstrate requirement extraction, exact source-span citation, competency mapping, rubric generation, and human approval of the revised brief.

### 2.2 Stage 2 — Evaluation Integrity Hero Scenario (Prompt 3)
- **Candidates:** Two synthetic applicants for the same `Senior Software Engineer` role:
  - **Daniel** (`candidate_code`: `"CAND-DANIEL-01"`)
  - **Maya** (`candidate_code`: `"CAND-MAYA-02"`)
- **Equivalence Design:**
  - Equivalent fictional qualifications and resume baseline (`qualifications_summary`).
  - Identical **5 structured interview questions** mapped to the role rubric competencies (`system_design`, `backend_reliability`, `cross_team_communication`, `code_review_quality`, `incident_ownership`).
  - Identical **scripted technical answers** in `reference_transcript` / `verified_transcript`.
- **Audio & Transcripts:**
  - Optional synthetic audio files referenced at `/demo/audio/daniel_sse.wav` and `/demo/audio/maya_sse.wav` under `frontend/public/demo/audio/` (with graceful UI audio-unavailable fallback when audio assets are absent).
  - Verified, editable reference transcripts serving as the deterministic primary analysis input (no live speech-to-text dependency; `POST /api/interviews/{id}/transcribe` loads the verified reference transcript fallback and `PATCH /api/interviews/{id}/transcript` persists human edits).
- **Seeded Evaluator Comments (Inconsistency Scenario):**
  - Equivalent human-entered rubric scores across both evaluations (`score: 3` or `4` per competency).
  - Interviewer notes evaluate the same technical evidence differently—describing comparable assertiveness/ownership in technical trade-offs as **"confident"** for Daniel and **"aggressive"** for Maya.
  - Clara flags this via `POST /api/evaluations/compare` as a **potential evaluation inconsistency requiring human review**, citing paired exact comments and the corresponding rubric/transcript excerpts (`paired_evidence`)—never as automated proof of discrimination.
- **Hard Guardrails:**
  - Candidate evaluation prompts must never inspect voice pitch, accent, tone, facial expression, or inferred personality.
  - No inference of gender, race, age, disability, or protected attributes from names or voices.
  - Idempotent replay via `POST /api/interviews/hero-demo` (and baseline seed alignment) must never duplicate candidate, interview, or evaluation rows.

### 2.3 Stage 3 — Decision Transparency (Prompt 4)
- **Decision Record:** Compiles the approved `Senior Software Engineer` role and rubric version, Daniel and Maya's transcript evidence, human-entered rubric scores, interviewer comments, flagged findings, and reviewer resolutions (`accepted`, `dismissed`, `needs_more_evidence` with required rationale).
- **Auditability:** Every reviewer action is persisted as an append-only `AuditEvent`, and every statement in the AI-drafted rationale must trace back to stored evidence (or be explicitly marked as missing).

### 2.4 Workforce Equity Intelligence & Funnel Aggregates (Prompt 5)
- **Candidate Profiles (Funnel Context):** 20–40 synthetic candidate profiles if needed to back funnel totals.
- **Employee & Compensation Records:** 100–300 internally consistent synthetic employee records (or consistent aggregates) spanning job families, organizational levels (including leadership levels), base/total compensation, tenure, promotions, and retention.
- **Hiring-Funnel Rows:** 100–300 synthetic hiring-funnel rows or internally consistent stage counts (applied → screen → onsite → offer → hired).
- **Demographic Isolation & Small-Cell Rules:**
  - Voluntarily self-reported demographic group labels are stored separately from individual candidate assessment tables and are never included in candidate-evaluation AI prompts.
  - All pay-gap, representation, promotion, and funnel metrics are computed deterministically in Python/SQL.
  - Results include sample counts (`n`), data coverage notes, descriptive framing (correlation/gap vs. causation), and small-cohort warnings/suppression when cohort size is below `MIN_COHORT_SIZE` (default `10`).

---

## 3. Verification Rules for Synthetic Data

1. Every UI page and exported report powered by this dataset must visibly display a **Synthetic demo data** notice.
2. Seed scripts must be replayable and idempotent with fixed, documented seeds.
3. No real person's PII, real candidate data, or real company compensation records may be placed in seed files or fixtures.
