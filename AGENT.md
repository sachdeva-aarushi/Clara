# CLARA — Agent Operating Brief

> Read this file before making any code change. It is the single source of truth for product scope, architecture, engineering rules, and visual direction.

## 1. Product context

**Product:** Clara — AI Hiring-Integrity Agent  
**Hackathon:** InnovateHER Hackathon: Girls Who Code  
**Track:** Advocacy & Social Impact  
**Submission deadline:** 14 December 2026, 3:30 AM IST  
**Builder:** Solo developer  
**Product form:** Single-tenant enterprise web application for a fictional company, Northstar Technologies.  
**Demo data:** Synthetic candidates, interviews, hiring records, employees and compensation only.

Clara helps enterprise HR and hiring teams inspect fairness and consistency across the employee lifecycle. It is a review and assurance layer around human decisions, not an automated hiring system.

**Product promise:** Make hiring criteria explicit, evaluations evidence-based, and workforce disparities visible enough to investigate and act on.

### Core problem

Job requirements, interview evidence, interviewer feedback, hiring outcomes and workforce records often live in disconnected systems. Vague or excessive requirements, subjective feedback and inconsistent evaluation can be difficult to inspect. Pay, promotion and leadership representation gaps may remain hidden without structured analysis.

### Product north star

A user can complete one evidence-grounded workflow:

1. Audit a role before recruitment.
2. Inspect candidate evidence and evaluator feedback during recruitment.
3. Create a traceable, human-reviewed decision record after evaluation.
4. Inspect aggregate pay, leadership representation and hiring/progression patterns.

**USP:** Clara moves from reporting inequality to intervention: it connects role design, evidence review, decision traceability and workforce outcomes in one workflow. Findings must link to the source requirement, transcript excerpt, evaluator comment or metric that supports them.

## 2. Product scope

### Stage 1 — Role Integrity (before recruitment)
- Accept pasted or uploaded job descriptions plus role family and seniority.
- Extract responsibilities, requirements, skills, experience, seniority and ambiguous wording.
- Separate essential from preferred requirements.
- Flag vague, duplicated, inflated or weakly justified requirements.
- Map requirements to observable competencies.
- Suggest a clearer role brief and structured interview rubric.
- Preserve the original wording and exact evidence spans for each finding.
- Human user reviews and approves the revised brief/rubric.

### Stage 2 — Evaluation Integrity (during recruitment)
- Show two synthetic candidates applying for the same role.
- Play synthetic audio recordings when the assets are present; otherwise provide a graceful audio-unavailable state.
- Use verified, editable reference transcripts as the reliable analysis input. Live speech-to-text is not required for the MVP.
- Extract transcript evidence by question and competency against the approved rubric.
- Compare evaluator feedback against the same rubric and evidence.
- Flag unsupported judgments, subjective labels and inconsistent characterizations, with paired source excerpts.
- Hero scenario: comparable technical evidence is described as “confident” for one candidate and “aggressive” for another. Flag a **potential evaluation inconsistency**, not proof of discrimination.
- Allow a human reviewer to accept, dismiss or request more evidence, including a reason.

### Stage 3 — Decision Transparency (after evaluation)
- Compile role criteria and rubric version, transcript evidence, human-entered scores, interviewer comments, open findings and review resolutions.
- Identify missing evidence and unresolved flags.
- Generate a structured rationale draft strictly from stored evidence.
- Require human approval before a candidate-facing explanation is shared.
- Persist a versioned audit trail of reviewer actions.
- Provide a printable/exportable decision record if time permits.

### Workforce Equity Intelligence (cross-cutting)
- Calculate raw mean and median compensation differences from synthetic employee data.
- Calculate like-for-like comparisons within job family and level where sample sizes permit.
- Show representation by organizational level, especially leadership levels.
- Show promotion rates, retention and hiring-funnel conversion by voluntarily self-reported demographic groups where data exists.
- Display cohort counts, data coverage and a small-cell warning/suppression rule (configurable; default minimum cohort size 10).
- Clearly distinguish descriptive gaps from evidence of causation or unlawful discrimination.
- Numerical calculations must be deterministic Python/SQL, never LLM-generated.

## 3. Hard product boundaries

- Clara does **not** select, reject, rank or recommend candidates.
- Clara does **not** decide whether discrimination or unlawful conduct occurred.
- Clara does **not** infer gender, race, age, disability or other protected attributes from names, voices, faces, accents or behaviour.
- Do not use facial expression, pitch, accent, speaking style, emotion or inferred personality to evaluate candidate competence.
- Candidate competence is assessed only from reviewer-approved transcript evidence against a predefined job-related rubric.
- Keep voluntarily supplied demographic data separate from individual candidate assessment prompts and tables. Use it only for authorized aggregate analysis.
- Clara does not provide jurisdiction-specific legal advice or compliance certification.
- No live ATS/HRIS integration or production-grade enterprise identity system is required for this hackathon MVP.
- Do not represent synthetic demo metrics as real-world findings.

## 4. Technical architecture

Use a TypeScript frontend and Python backend in one repository.

| Layer | Required technology |
|---|---|
| Frontend | Next.js App Router, React, TypeScript |
| UI | Tailwind CSS, shadcn/ui where useful, Lucide icons |
| Charts | Recharts, only for workforce summaries |
| Forms | React Hook Form + Zod where useful |
| Backend | Python, FastAPI, Pydantic |
| Persistence | PostgreSQL via Supabase; SQLAlchemy; migrations preferred |
| AI | Groq API through the official Groq Python SDK and a provider adapter; model configured through `GROQ_MODEL` |
| Analytics | Python / Pandas / SQL; deterministic calculations |
| File storage | Supabase private bucket if needed; static synthetic demo audio may live in `frontend/public/demo/audio/` |
| Testing | Pytest + HTTPX; frontend lint, typecheck and production build |
| Deployment target | Vercel frontend, Render FastAPI service, Supabase PostgreSQL/storage |

### Architecture rules
- Keep frontend, API, domain services, AI adapter, database models and analytics separated.
- Frontend calls FastAPI only through one typed API client; never call Groq or Supabase secret-key APIs from the browser.
- Keep API contracts in Pydantic schemas and mirror them with TypeScript types. Agree the contract before implementing UI/API in parallel.
- All external AI calls go through `backend/app/services/ai/` (provider adapter); no direct Groq calls in route handlers.
- Use the official `groq` Python package (`Groq` client) with `GROQ_API_KEY`, `GROQ_MODEL` and `GROQ_BASE_URL` loaded from backend settings. Default model: `openai/gpt-oss-120b`; keep it configurable.
- For schema-constrained extraction, use Groq `response_format` with `type="json_schema"` and `strict=true` only on a model documented to support strict structured outputs; retain Pydantic validation and a bounded retry/error path.
- Validate model output with Pydantic. Use Groq Structured Outputs with strict JSON Schema on the configured supported model when practical, then validate every result with Pydantic. Reject malformed results and handle provider errors clearly. Keep JSON-schema construction compatible with Groq limitations.
- Every finding must carry a source reference (source type, record ID, excerpt or character span, and rationale). A finding without traceable evidence is invalid.
- LLMs interpret text, extract evidence and draft explanations. Python/SQL calculate all counts, rates, differences and statistical summaries.
- Use a modular backend orchestrator with bounded specialist services. Do **not** build five free-running autonomous product agents; this is a solo-developer MVP and must be testable.
- Keep seeded demo workflows replayable and idempotent.
- Build the transcript-first analysis path; do not make live transcription a blocker.
- Provide loading, empty, validation and error states. No dead buttons or fake success states.

## 5. Data model and API direction

Core entities:
- `Organization` (one Northstar Technologies demo tenant)
- `Role` (description, role family, level, extracted requirements, approved rubric, version)
- `Candidate` (display ID and role reference; no inferred sensitive attributes)
- `CandidateDemographics` (separate restricted voluntary group and consent metadata, aggregate analysis only)
- `Interview` (candidate, role, question set, audio reference, verified transcript, status)
- `Evaluation` (interviewer comments, human-entered scores, rubric version)
- `Finding` (category, severity, source references, rationale, suggested action, review status)
- `DecisionRecord` (role/rubric version, evidence, human scores, unresolved findings, reviewer and status)
- `WorkforceSnapshot` (period, job family, level, group, headcount and compensation aggregates/records)
- `AuditEvent` (actor, entity, action, timestamp and details)

Initial API surface (adjust only when necessary and update both frontend/backend contracts together):
- `GET /api/health`
- `POST /api/roles/audit`
- `GET /api/roles/{role_id}`
- `POST /api/interviews`
- `POST /api/interviews/{interview_id}/transcribe` (MVP loads the verified transcript fallback; no live STT dependency)
- `POST /api/interviews/{interview_id}/analyze`
- `POST /api/evaluations/compare`
- `POST /api/decision-records`
- `GET /api/decision-records/{record_id}`
- `POST /api/workforce/pay-gap`
- `POST /api/workforce/representation`
- `GET /api/findings`
- `PATCH /api/findings/{finding_id}`

Keep route naming and response envelopes consistent. Use API versioning only if it does not slow the MVP; otherwise keep this exact `/api` prefix.

## 6. Synthetic demo data

Seed one fictional enterprise: **Northstar Technologies**.

Minimum useful dataset:
- 1 organization.
- 1 primary Senior Software Engineer role and a few additional sample roles if easy.
- 2 synthetic candidates, Daniel and Maya, with equivalent fictional qualifications.
- Same five questions and same scripted technical answers for both candidates.
- Two synthetic audio files (if produced separately) plus verified reference transcripts.
- Seeded interviewer comments that describe comparable evidence differently (for example “confident” vs “aggressive”).
- 20–40 synthetic candidate profiles if needed for funnel totals.
- 100–300 synthetic employee records or consistent aggregates for pay and representation analysis.
- 100–300 synthetic hiring-funnel rows or internally consistent stage counts.

Every UI and report must visibly state **Synthetic demo data**. Make seed scripts repeatable without duplicating records. Use fixed, documented seeds so demo values remain stable.

## 7. Visual direction — screenshot references supplied by the owner

The owner supplied two enterprise UI references:
1. STARK: white operational workspace, compact left sidebar, serif page headings, fine light-gray borders, restrained black controls, subdued metadata, minimal card treatment.
2. CraftCall: white sidebar/header over a very light blue-gray workspace, dark navy active navigation, navy typography, white cards, thin cool-gray borders, restrained teal/green status indicators and subtle shadows.

**Important font note:** Screenshot pixels do not reliably identify the exact original font files. Match the visible typography as closely as possible using this pairing:
- Headings and editorial page titles: `Georgia, 'Times New Roman', serif`.
- Body, navigation, forms and data tables: `Inter, Arial, sans-serif` (use a reliable local/system fallback; do not block builds on remote font loading).

### Color tokens
Use these as the initial design tokens, sampled/approximated from the references:
- App background: `#F1F5F9`
- Main surface: `#FFFFFF`
- Secondary surface: `#F8FAFC`
- Primary text: `#0F172A`
- Muted text: `#526987`
- Primary navy: `#183B63`
- Deep navy: `#152F4D`
- Border: `#CBD5E1`
- Teal accent: `#0F766E`
- Success: `#059669`
- Warning: `#B45309`
- Critical: `#BE123C`

### Visual rules
- Minimal, calm, institutional enterprise UI. Spacious but information-dense enough for HR workflows.
- White cards with thin cool-gray borders and only subtle shadows. Slightly rounded corners; avoid pill-heavy UI.
- Left navigation rail, compact top workspace bar, clear page title/subtitle, concise metric cards, structured tables and evidence panels.
- Use navy for active navigation and primary actions; teal/green only for positive status; warning/danger colors only for status.
- No gradients, no emoji, no glassmorphism, no glow, no neon, no oversized decorative illustrations, no purple, no yellow, no random accent colors.
- Do not copy the reference brands/logos; apply their design language to Clara's own wordmark and information architecture.
- The owner will refine the full visual design later. During the MVP, prioritize consistent layout, clear hierarchy and functional components; do not spend time on decorative polish.

## 8. Coding and collaboration rules

- Work feature-by-feature on the branch created by the owner. Do not switch branches, commit, push, merge or rewrite Git history; the owner handles Git.
- Before coding, inspect the repo, read this file and report the current branch.
- Use TypeScript strictness and typed API payloads. Avoid `any` unless documented and unavoidable.
- Use Python type hints, Pydantic request/response schemas and modular service functions.
- Add tests with every feature; do not postpone all tests to the end.
- Use parameterized queries/ORM; validate uploads and limit file size/type.
- Never hardcode secrets. Read configuration from environment variables. `.env.example` files contain placeholders only.
- Keep CORS restricted to local and deployed frontend origins.
- Do not add libraries without a concrete need. Prefer the chosen stack.
- Avoid large rewrites, unnecessary abstractions, duplicate components and mock data masquerading as live results.
- If an external API key is absent, make the provider error explicit and keep deterministic test fakes in tests only. Do not silently claim an AI result was generated when it was not.
- After each feature: run backend tests, frontend lint/typecheck/build as applicable; report commands and results, known issues and manual steps.

## 9. Required coding subagents for every implementation prompt

For every feature prompt, create exactly three implementation subagents and have them work in parallel with clear file ownership:

1. **Frontend Agent** — owns `frontend/`; builds screens, state, forms, data display and typed API integration. Does not change backend implementation.
2. **Backend Agent** — owns `backend/`; builds FastAPI routes, schemas, services, models, migrations, AI adapter and seed logic. Does not change frontend implementation.
3. **Integration & QA Agent** — owns cross-layer contracts, `docs/api-contracts.md` and tests; agrees request/response schemas with both agents before they diverge, checks frontend/backend wiring continuously, adds API/integration tests and runs relevant frontend/backend checks while the other two agents are building. It must not wait until the end to test. It coordinates fixes rather than making unannounced overlapping edits.

The parent coding agent is the technical lead: define the contract first, delegate in parallel, resolve conflicts, integrate, run the full checks and provide a concise handoff. If the coding environment cannot create real subagents, state that limitation and execute the same three workstreams in parallel/sequence without pretending separate agents were created.

## 10. Six-prompt MVP build sequence

1. Foundation: monorepo structure, Next.js shell, FastAPI shell, configuration, database connection/migration baseline, health endpoint, typed API client, test harness and seed entry point.
2. Stage 1 Role Integrity: job-description ingest, extraction, requirements audit, competency rubric and evidence-linked findings.
3. Stage 2 Evaluation Integrity: two candidate interviews, transcript-first workflow, competency evidence extraction, evaluator feedback comparison and human review findings.
4. Stage 3 Decision Transparency: decision record generation, human approval/review state, persistent audit events and print/export view.
5. Workforce Equity Intelligence: deterministic pay-gap, leadership representation, progression and hiring-funnel metrics with sample-size/data-quality notes.
6. Release hardening: full integration, seeded demo replay, error/loading states, security checks, tests, README, deployment configuration and submission readiness.

### Cut line
If time becomes constrained, preserve a complete Stage 1 → Stage 2 → Stage 3 workflow and reduce workforce analytics to one raw/like-for-like pay comparison and one leadership representation-by-level view. Never sacrifice evidence references, human review or the demo video.

## 11. Definition of done

- Fresh clone can be configured using documented `.env.example` files.
- Seed command creates a stable Northstar demo tenant and all required synthetic records.
- Role audit returns structured results with evidence references.
- Both interviews play when assets exist and always have verified transcript fallback.
- Equivalent scripted answers are evaluated against the same rubric; feedback inconsistencies cite both comments.
- Reviewer action persists and appears in the decision record/audit trail.
- Workforce metrics are calculated in Python/SQL and display sample sizes and synthetic labels.
- Frontend and backend run locally; backend health endpoint succeeds.
- Tests, lint, typecheck and production build pass, or any remaining issue is explicitly documented.
- Deployment variables and setup instructions are documented; no secret is committed.
