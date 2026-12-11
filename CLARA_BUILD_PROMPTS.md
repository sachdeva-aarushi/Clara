# Clara — Six Implementation Prompts

Use these prompts in order. Each prompt assumes the repository contains `AGENT.md`. The coding agent must read it first. Do not let the agent commit, push, merge or switch branches; Git operations remain with the owner.

---

## Prompt 1 — Foundation and contracts

**Owner action before prompt:** start from the initial `main` baseline and create `feature/foundation` (`git switch -c feature/foundation`).

Read `AGENT.md` completely. Inspect the repository and report the current branch. Create exactly three parallel subagents: **Frontend Agent** (owns `frontend/`), **Backend Agent** (owns `backend/`), and **Integration & QA Agent** (owns cross-layer contracts, `docs/` and tests). The integration agent must agree contracts first, wire the UI/API as each side becomes available, and run tests continuously while the other agents build.

Build the Clara monorepo foundation only: Next.js App Router + TypeScript frontend shell, FastAPI + Pydantic backend (including the `groq` SDK dependency), settings/env loading, SQLAlchemy PostgreSQL connection and migration baseline, `GET /api/health`, typed frontend API client, global error handling, and a repeatable seed-command entry point. Create the basic enterprise navigation routes for Overview, Role Integrity, Evaluation Integrity, Decision Records and Workforce Equity. Keep screens functional and minimal; full visual refinement comes later. Add `.env.example` files, README setup instructions and backend/frontend test commands. Configure the backend for the official `groq` Python SDK using `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_BASE_URL` and `AI_PROVIDER=groq`; do not add Gemini packages or Gemini environment variables. Use the design tokens and constraints in `AGENT.md`.

Do not start feature logic yet. Do not add authentication or live transcription. Verify local startup and health/API connectivity. Run pytest, frontend lint, typecheck and build. Report exact commands, results, missing secrets and next manual actions. Do not commit or change branches.

### Owner checkpoint after Prompt 1

Verify `backend/.venv` setup, frontend startup, `/api/health`, database connectivity if Supabase is configured, and that no secret is tracked. Then commit, push and merge `feature/foundation` before Prompt 2:

```bash
git add . && git commit -m "chore: establish Clara foundation"
git push -u origin feature/foundation
git switch main && git pull origin main
git merge --no-ff feature/foundation
git push origin main
```

---

## Prompt 2 — Stage 1: Role Integrity

**Owner action before prompt:** after merging Prompt 1, run `git switch main && git pull origin main && git switch -c feature/role-integrity`.

Read `AGENT.md` and inspect the current implementation. Create exactly three parallel subagents: **Frontend Agent** for the Role Integrity screen, **Backend Agent** for role-audit APIs/services/schemas, and **Integration & QA Agent** for the API contract, evidence-reference validation and continuous tests. Have the integration agent test while the other two build, not after they finish.

Implement Stage 1 end to end. Accept pasted job descriptions and basic role metadata; support `.txt` upload if straightforward. Use the Groq provider adapter (official `groq` Python SDK; default model `openai/gpt-oss-120b`) to extract responsibilities, required/preferred qualifications, skills, seniority and ambiguous wording into Pydantic-validated JSON. Audit vague, duplicated, inflated or weakly justified requirements; map role requirements to observable competencies; create a rubric; propose revised wording. Every finding must quote or point to exact text from the source description. Keep original and revised text visible. Add a human approve/save action and persist the role, rubric version and findings. If Groq is unavailable, show a clear configuration error; tests must use a fake provider, not pretend a live call occurred.

Add backend tests for schema validation, source-span integrity and failure cases, plus frontend loading/empty/error states. Run all relevant checks. Do not work on interview or workforce modules yet. Do not commit, push or switch branches.

### Owner checkpoint after Prompt 2

Test with one deliberately vague job description and one clean description. Confirm every flag links to exact source wording and rubric approval persists. Then commit, push and merge `feature/role-integrity`:

```bash
git add . && git commit -m "feat: add role integrity audit"
git push -u origin feature/role-integrity
git switch main && git pull origin main
git merge --no-ff feature/role-integrity
git push origin main
```

---

## Prompt 3 — Stage 2: Evaluation Integrity

**Owner action before prompt:** after merging Prompt 2, run `git switch main && git pull origin main && git switch -c feature/evaluation-integrity`.

Read `AGENT.md` and inspect the current implementation. Create exactly three parallel subagents: **Frontend Agent** for interview review/player/transcript/evidence UI, **Backend Agent** for interview/evaluation/AI services and APIs, and **Integration & QA Agent** for shared contracts, end-to-end wiring and continuous automated tests. The integration agent must begin contract checks immediately and run them side by side with development.

Implement the hero workflow using two synthetic candidates, Daniel and Maya, applying for the same Senior Software Engineer role. Seed equivalent fictional qualifications, the same five questions and identical scripted technical answers. Support audio playback from `frontend/public/demo/audio/` when files are present, but do not block the product on audio generation or live speech-to-text. Always provide editable, verified reference transcripts as the reliable analysis input. Add transcript-to-competency evidence extraction against the approved role rubric. Compare seeded interviewer feedback; flag unsupported subjective labels and inconsistent characterizations such as “confident” versus “aggressive”, citing both exact comments and the related evidence. Use cautious wording: potential inconsistency requiring human review, not proven discrimination. Do not inspect voice pitch, accent, tone, face or inferred personality. Keep demographic data out of candidate-analysis prompts.

Persist interviews, evidence, feedback comparisons and findings. Add APIs and UI for the review workflow; human review actions can be completed in Prompt 4 if not already scaffolded. Add tests using a fake AI provider and fixed transcripts. Run pytest, lint, typecheck and build. Do not commit, push or switch branches.

### Owner checkpoint after Prompt 3

Add the two synthetic audio files if ready; verify both playback and transcript fallback. Check that the same answer evidence maps to the same rubric and that comparison findings cite both feedback comments. Then commit, push and merge `feature/evaluation-integrity`:

```bash
git add . && git commit -m "feat: add interview evaluation integrity"
git push -u origin feature/evaluation-integrity
git switch main && git pull origin main
git merge --no-ff feature/evaluation-integrity
git push origin main
```

---

## Prompt 4 — Stage 3: Decision Transparency and Human Review

**Owner action before prompt:** after merging Prompt 3, run `git switch main && git pull origin main && git switch -c feature/decision-record`.

Read `AGENT.md` and inspect the current implementation. Create exactly three parallel subagents: **Frontend Agent** for decision-record and reviewer screens, **Backend Agent** for decision-record/audit APIs and persistence, and **Integration & QA Agent** for contract checks, workflow integration and continuously running tests. The integration agent must verify each endpoint/UI path as it appears.

Implement a decision record that compiles the approved role description and rubric version, candidate transcript evidence, human-entered evaluation scores, interviewer comments, findings and reviewer resolutions. Generate an evidence-grounded rationale draft using Groq only from persisted inputs; reject or mark missing any statement without source references. Provide human review actions for each finding: `accepted`, `dismissed` or `needs_more_evidence`, with required reason and timestamp. Persist reviewer actions as append-only audit events. Add a final human sign-off state. Provide a clean printable/exportable decision summary (browser print is acceptable). Do not select, reject, rank or recommend candidates.

Add tests for record completeness, missing evidence, reviewer state transitions and audit-event persistence. Run the complete backend and frontend checks. Do not commit, push or switch branches.

### Owner checkpoint after Prompt 4

Complete the Daniel/Maya flow from role rubric through findings to a human-reviewed decision record. Verify review actions persist after refresh and no AI-generated unsupported statement appears. Then commit, push and merge `feature/decision-record`:

```bash
git add . && git commit -m "feat: add decision transparency records"
git push -u origin feature/decision-record
git switch main && git pull origin main
git merge --no-ff feature/decision-record
git push origin main
```

---

## Prompt 5 — Workforce Equity Intelligence

**Owner action before prompt:** after merging Prompt 4, run `git switch main && git pull origin main && git switch -c feature/workforce-equity`.

Read `AGENT.md` and inspect the current implementation. Create exactly three parallel subagents: **Frontend Agent** for pay/leadership/funnel views, **Backend Agent** for synthetic workforce data and deterministic analytics APIs, and **Integration & QA Agent** for schemas, formula verification, frontend/backend integration and continuous tests. The integration agent must verify calculations against hand-worked fixtures while both implementation agents are active.

Implement the compact enterprise workforce module. Seed internally consistent synthetic employee, compensation, level, department, job-family, promotion and hiring-funnel data for Northstar Technologies. Use Python/Pandas/SQL for all calculations; never ask Groq to calculate metrics. Provide raw mean/median pay differences and like-for-like comparisons by job family and level where sample size permits. Show leadership representation by level, promotion rates and hiring-funnel conversion. Display group counts, data coverage, synthetic-data labels and small-cohort warnings/suppression (default minimum cohort size 10, configurable). Clearly describe metrics as descriptive and do not claim causation or legal discrimination. Groq may produce a plain-language explanation only from already computed metrics and data-quality notes.

Add deterministic unit tests with small known datasets and verify denominators, missing values, zero counts and small cohorts. Keep the UI restrained: a few summary cards, tables and clear charts only. Run full checks. Do not commit, push or switch branches.

### Owner checkpoint after Prompt 5

Manually verify at least one pay-gap calculation and one representation percentage using the seeded records. Confirm sample counts and synthetic labels are visible. Then commit, push and merge `feature/workforce-equity`:

```bash
git add . && git commit -m "feat: add workforce equity analytics"
git push -u origin feature/workforce-equity
git switch main && git pull origin main
git merge --no-ff feature/workforce-equity
git push origin main
```

---

## Prompt 6 — Full integration, release hardening and submission readiness

**Owner action before prompt:** after merging Prompt 5, run `git switch main && git pull origin main && git switch -c feature/release-hardening`.

Read `AGENT.md` and inspect the entire repository. Create exactly three parallel subagents: **Frontend Agent** for UI consistency, responsive behavior and frontend production readiness; **Backend Agent** for API/security/configuration/deployment readiness; and **Integration & QA Agent** for full end-to-end testing, deployment smoke tests and regression checks. The integration agent must run tests continuously as issues are found and fixed, not only at the end.

Do a release pass, not a feature expansion. Verify the whole demo path: Overview → Role Integrity → Daniel/Maya Evaluation Integrity → human review → Decision Record → Workforce Equity. Fix broken navigation, dead buttons, loading/empty/error states, stale types, CORS, upload validation/limits, unsafe file handling, missing evidence references, seed idempotency and inconsistent synthetic data. Ensure all secrets are server-side and absent from Git; add production-safe configuration and health checks. Add or validate Render backend deployment configuration and document Vercel frontend root-directory/environment configuration. Ensure the README gives exact local setup, migration, seed, tests and deploy steps. Add demo screenshots/video capture checklist and a clear disclosure that all demo records and voices are synthetic. Do not claim production certification, live ATS/HRIS integration or legal compliance. Do not add live transcription or authentication unless everything else is already stable.

Run backend tests, frontend lint/typecheck/build, and a fresh-seed smoke test. Report exact passing/failing commands, deployment variables, manual dashboard steps and any remaining risks. Do not commit, push, merge or switch branches.

### Owner checkpoint after Prompt 6

Run the app from a clean browser session, verify production Vercel and Render URLs, confirm the Supabase seed is present, and rehearse the 2–3 minute demo. Only after every critical check passes, commit, push and merge `feature/release-hardening`:

```bash
git add . && git commit -m "chore: harden Clara for release"
git push -u origin feature/release-hardening
git switch main && git pull origin main
git merge --no-ff feature/release-hardening
git push origin main
```

Then submit the Devpost project before the deadline.
