# Clara API & Cross-Layer Contracts

> **Status:** Workforce Equity Intelligence (Prompt 5)  
> **Source of Truth:** `AGENT.md`  
> This document defines the shared contract between the Next.js frontend (`frontend/`) and FastAPI backend (`backend/`). Both layers must keep TypeScript interfaces and Pydantic schemas aligned with this specification.

---

## 1. Base URL, Prefix & Transport Rules

- **Frontend Base URL Variable:** `NEXT_PUBLIC_API_BASE_URL` (default: `http://localhost:8000`)
- **API Route Prefix:** `/api` (all backend endpoints are mounted under `/api`; do not add `/v1` unless explicitly versioned later)
- **Example Full URL:** `http://localhost:8000/api/health`
- **Serialization:** JSON (`application/json; charset=utf-8`), `snake_case` field names across Pydantic schemas and TypeScript API types.
- **Timestamps:** ISO 8601 UTC strings (e.g., `2026-12-12T00:00:00Z`).
- **CORS:** Restricted to origins listed in backend `CORS_ORIGINS` (default `http://localhost:3000`).
- **Browser Boundary:** Frontend calls FastAPI exclusively through a single typed API client (`frontend/src/lib/api/`). The browser must never call Groq APIs or Supabase secret-key APIs directly.

---

## 2. Global Error Envelope

All `4xx` and `5xx` responses returned by FastAPI—including request validation failures (`422`), HTTP exceptions (`404`, `400`, `503`), and unhandled server errors (`500`)—must use this uniform JSON structure:

```json
{
  "error": {
    "code": "string",
    "message": "string",
    "details": "object | array | null"
  }
}
```

### Standard Error Codes

| Code | Typical HTTP Status | Meaning |
|---|---|---|
| `VALIDATION_ERROR` | `400` or `422` | Request body, query parameter, upload type/size, or Pydantic schema validation failure. |
| `NOT_FOUND` | `404` | Requested resource (`role_id`, `interview_id`, `finding_id`, `record_id`, etc.) does not exist. |
| `CONFIGURATION_ERROR` | `500` or `503` | Required server configuration is missing or invalid (for example, missing `GROQ_API_KEY` when an AI endpoint is invoked). |
| `AI_PROVIDER_ERROR` | `502` or `503` | Upstream Groq API call failed, timed out, or returned output that failed Pydantic/JSON schema validation. |
| `DATABASE_ERROR` | `500` or `503` | Database connection failure, query error, or migration/persistence error. |
| `INTERNAL_ERROR` | `500` | Unexpected unhandled backend exception. |

### Example Error Response (`422 Unprocessable Entity`)

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [
      {
        "loc": ["body", "title"],
        "msg": "Field required",
        "type": "missing"
      }
    ]
  }
}
```

---

## 3. Implemented Foundation Endpoint

### `GET /api/health`

Verifies backend service availability, database connectivity, and AI provider configuration state without making an external paid/network AI call.

#### Response (`200 OK`)

```json
{
  "status": "ok | degraded",
  "service": "clara-backend",
  "version": "0.1.0",
  "environment": "development",
  "demo_mode": true,
  "timestamp": "2026-12-12T00:00:00Z",
  "database": {
    "status": "connected | disconnected | unconfigured",
    "detail": "string | null"
  },
  "ai": {
    "provider": "groq",
    "model": "openai/gpt-oss-120b",
    "configured": false
  }
}
```

#### Field Semantics

| Field | Type | Description |
|---|---|---|
| `status` | `"ok" \| "degraded"` | `"ok"` when `database.status == "connected"`; `"degraded"` when `database.status` is `"disconnected"` or `"unconfigured"`. |
| `service` | `string` | Fixed service identifier: `"clara-backend"`. |
| `version` | `string` | Backend application version (`"0.1.0"`). |
| `environment` | `string` | Mirrors `APP_ENV` (e.g., `"development"`, `"production"`). |
| `demo_mode` | `boolean` | Mirrors `DEMO_MODE` (`true` for Northstar synthetic demo workspace). |
| `timestamp` | `string` | Current UTC time in ISO 8601 format (`Z`). |
| `database.status` | `"connected" \| "disconnected" \| "unconfigured"` | `"unconfigured"` if `DATABASE_URL` is absent or placeholder; `"connected"` if `SELECT 1` succeeds; `"disconnected"` if connection/query fails. |
| `database.detail` | `string \| null` | `null` when connected cleanly, or a sanitized diagnostic message when disconnected/unconfigured (must never leak credentials or connection strings). |
| `ai.provider` | `string` | Mirrors `AI_PROVIDER` (`"groq"`). |
| `ai.model` | `string` | Mirrors `GROQ_MODEL` (default `"openai/gpt-oss-120b"`). |
| `ai.configured` | `boolean` | `true` only when `GROQ_API_KEY` is set to a non-empty, non-placeholder value. |

---

## 4. Foundation Database Entities & Seed Contract

### 4.1 Core Foundation Tables

Only the foundation entities below are required in Prompt 1. Additional domain tables (`Role`, `Candidate`, `CandidateDemographics`, `Interview`, `Evaluation`, `Finding`, `DecisionRecord`, `WorkforceSnapshot`) are added in Prompts 2–5.

#### `Organization` (`organizations`)

Represents the single-tenant enterprise workspace.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | Primary Key | Generated UUID |
| `name` | `String(255)` | Not Null | `"Northstar Technologies"` |
| `slug` | `String(120)` | Unique, Not Null, Indexed | `"northstar-technologies"` |
| `industry` | `String(120)` | Nullable | e.g., `"Enterprise Software"` |
| `is_demo` | `Boolean` | Not Null, Default `true` | Marks synthetic demo tenant |
| `created_at` | `DateTime(timezone=True)` | Not Null, UTC server default | Creation timestamp |
| `updated_at` | `DateTime(timezone=True)` | Not Null, UTC server default/onupdate | Last update timestamp |

#### `AuditEvent` (`audit_events`)

Append-only audit trail for system, seed, and human reviewer actions.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | Primary Key | Generated UUID |
| `organization_id` | `UUID` | Foreign Key -> `organizations.id`, Not Null, Indexed | Tenant scope |
| `actor` | `String(120)` | Not Null | e.g., `"system:seed"`, `"reviewer:hr_lead"` |
| `entity_type` | `String(80)` | Not Null, Indexed | e.g., `"organization"`, `"role"`, `"finding"`, `"decision_record"` |
| `entity_id` | `String(120)` | Not Null, Indexed | Stringified UUID or stable identifier |
| `action` | `String(80)` | Not Null | e.g., `"seeded"`, `"audited"`, `"approved"`, `"reviewed"` |
| `details` | `JSON` / `JSONB` | Not Null, Default `{}` | Structured metadata; no PII/secrets |
| `created_at` | `DateTime(timezone=True)` | Not Null, UTC server default | Append-only event timestamp |

### 4.2 Stage 1 Domain Tables (Prompt 2)

#### `Role` (`roles`)

Persists audited role metadata, verbatim original description, revised role brief, structured extraction, competency map, versioned rubric, and human approval state.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | Primary Key | Generated UUID |
| `organization_id` | `UUID` | Foreign Key -> `organizations.id`, Not Null, Indexed | Tenant scope |
| `title` | `String(200)` | Not Null | Role title (e.g., `"Senior Software Engineer"`) |
| `role_family` | `String(120)` | Not Null | e.g., `"Engineering"` |
| `seniority` | `String(80)` | Not Null | e.g., `"Senior (L5)"` |
| `original_description` | `Text` | Not Null | Exact normalized source job description text |
| `revised_description` | `Text` | Not Null | Proposed/approved revised role brief |
| `extracted_data` | `JSON` / `JSONB` | Not Null | Responsibilities, essential/preferred requirements, skills, ambiguous wording, seniority assessment |
| `competencies` | `JSON` / `JSONB` | Not Null | Observable competencies mapped to requirements |
| `rubric` | `JSON` / `JSONB` | Not Null | Structured interview rubric (`version`, `summary`, `criteria`) |
| `rubric_version` | `Integer` | Not Null, Default `1` | Increments when rubric or revised wording is updated on approval |
| `status` | `String(40)` | Not Null, Default `"draft_audited"` | `"draft_audited"` or `"approved"` |
| `approved_by` | `String(120)` | Nullable | Human reviewer identifier |
| `approved_at` | `DateTime(timezone=True)` | Nullable | Approval UTC timestamp |
| `approval_notes` | `Text` | Nullable | Optional reviewer notes |
| `ai_provider` | `String(40)` | Not Null | `"groq"` |
| `ai_model` | `String(120)` | Not Null | Model identifier used for audit |
| `created_at` | `DateTime(timezone=True)` | Not Null, UTC server default | Creation timestamp |
| `updated_at` | `DateTime(timezone=True)` | Not Null, UTC server default/onupdate | Last update timestamp |

#### `Finding` (`findings`)

Evidence-grounded findings across stages (`role_integrity` in Stage 1; `evaluation_integrity` in Stage 2; reused by Stage 3 in Prompt 4). Every finding must reference an exact verified excerpt and character span from the source text (plus `paired_evidence` for Stage 2 cross-candidate comparisons).

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | Primary Key | Generated UUID |
| `organization_id` | `UUID` | Foreign Key -> `organizations.id`, Not Null, Indexed | Tenant scope |
| `role_id` | `UUID` | Foreign Key -> `roles.id`, Nullable, Indexed | Associated role (nullable for cross-stage reuse) |
| `interview_id` | `UUID` | Foreign Key -> `interviews.id`, Nullable, Indexed | Associated interview for Stage 2 findings |
| `evaluation_id` | `UUID` | Foreign Key -> `evaluations.id`, Nullable, Indexed | Associated evaluation for Stage 2 findings |
| `comparison_id` | `UUID` | Foreign Key -> `evaluation_comparisons.id`, Nullable, Indexed | Associated paired comparison for Stage 2 comparison findings |
| `stage` | `String(40)` | Not Null, Indexed | `"role_integrity"` (Stage 1) or `"evaluation_integrity"` (Stage 2) |
| `category` | `String(60)` | Not Null | Stage 1: `"vague"`, `"duplicated"`, `"inflated"`, `"weakly_justified"`. Stage 2: `"unsupported_judgment"`, `"subjective_label"`, `"inconsistent_characterization"`, `"missing_evidence"` |
| `severity` | `String(20)` | Not Null | `"low"`, `"medium"`, `"high"` |
| `source_type` | `String(60)` | Not Null | Stage 1: `"job_description"`. Stage 2: `"interview_transcript"`, `"evaluator_comment"`, `"paired_evaluation_comparison"` |
| `source_record_id` | `String(120)` | Not Null, Indexed | Stringified source record ID (`role_id`, `interview_id`, `evaluation_id`, or `comparison_id`) |
| `excerpt` | `Text` | Not Null | Verbatim substring from primary source (`original_description`, `verified_transcript`, or `evaluator.comments`) |
| `char_start` | `Integer` | Not Null | 0-based inclusive start offset (`source[char_start:char_end] == excerpt`) |
| `char_end` | `Integer` | Not Null | 0-based exclusive end offset |
| `paired_evidence` | `JSON` / `JSONB` | Nullable, Default `null` | Optional array of `PairedEvidenceReference` items linking both candidates' evaluator comments and transcript excerpts |
| `rationale` | `Text` | Not Null | Explanation of why the span was flagged |
| `suggested_revision` | `Text` | Nullable | Proposed clearer, evidence-grounded wording |
| `review_status` | `String(40)` | Not Null, Default `"open"` | `"open"`, `"accepted"`, `"dismissed"`, `"needs_more_evidence"` |
| `review_rationale` | `Text` | Nullable | Reviewer reason when acting on finding |
| `reviewed_by` | `String(120)` | Nullable | Human reviewer identifier |
| `reviewed_at` | `DateTime(timezone=True)` | Nullable | Review UTC timestamp |
| `created_at` | `DateTime(timezone=True)` | Not Null, UTC server default | Creation timestamp |
| `updated_at` | `DateTime(timezone=True)` | Not Null, UTC server default/onupdate | Last update timestamp |

### 4.3 Stage 2 Domain Tables (Prompt 3)

#### `Candidate` (`candidates`)

Synthetic or demo applicant profile scoped to a role. Must **never** store or infer gender, race, age, disability, or other protected attributes.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | Primary Key | Generated UUID |
| `organization_id` | `UUID` | Foreign Key -> `organizations.id`, Not Null, Indexed | Tenant scope |
| `role_id` | `UUID` | Foreign Key -> `roles.id`, Not Null, Indexed | Applied role |
| `candidate_code` | `String(64)` | Not Null, Indexed | Stable display/demo identifier (e.g., `"CAND-DANIEL-01"`, `"CAND-MAYA-02"`) |
| `display_name` | `String(120)` | Not Null | Synthetic display name (e.g., `"Daniel"`, `"Maya"`) |
| `qualifications_summary` | `Text` | Not Null | Equivalent fictional qualifications baseline |
| `is_demo` | `Boolean` | Not Null, Default `true` | Marks synthetic demo candidate |
| `created_at` | `DateTime(timezone=True)` | Not Null, UTC server default | Creation timestamp |
| `updated_at` | `DateTime(timezone=True)` | Not Null, UTC server default/onupdate | Last update timestamp |

#### `Interview` (`interviews`)

Structured interview record linking a candidate, role/rubric version, optional synthetic audio asset, verified transcript, and AI-extracted competency evidence.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | Primary Key | Generated UUID |
| `organization_id` | `UUID` | Foreign Key -> `organizations.id`, NotNull, Indexed | Tenant scope |
| `role_id` | `UUID` | Foreign Key -> `roles.id`, Not Null, Indexed | Associated role |
| `candidate_id` | `UUID` | Foreign Key -> `candidates.id`, Not Null, Indexed | Associated candidate |
| `rubric_version` | `Integer` | Not Null, Default `1` | Snapshot of `role.rubric_version` |
| `status` | `String(40)` | Not Null, Default `"scheduled"` | `"scheduled"`, `"transcribed"`, `"analyzed"` |
| `audio_url` | `String(500)` | Nullable | Relative/static audio path (e.g., `"/demo/audio/daniel_sse.wav"`); UI renders audio-unavailable fallback if absent/unplayable |
| `transcription_mode` | `String(40)` | Not Null, Default `"verified_transcript"` | Mirrors `TRANSCRIPTION_MODE` |
| `question_set` | `JSON` / `JSONB` | Not Null, Default `[]` | Array of `InterviewQuestion` (`question_index`, `competency_key`, `competency_name`, `prompt`) |
| `reference_transcript` | `Text` | Not Null | Seeded/reference transcript fallback loaded by `/transcribe` |
| `verified_transcript` | `Text` | Nullable | Active editable transcript analyzed by `/analyze` and `/compare` |
| `transcript_turns` | `JSON` / `JSONB` | Not Null, Default `[]` | Array of `TranscriptTurn` (`speaker`, `question_index`, `competency_key`, `text`, `char_start`, `char_end`) |
| `extracted_evidence` | `JSON` / `JSONB` | Not Null, Default `[]` | Array of verified `InterviewEvidenceItem` spans grounded in `verified_transcript` |
| `ai_provider` | `String(40)` | Nullable | `"groq"` once analyzed |
| `ai_model` | `String(120)` | Nullable | Model identifier used for analysis |
| `transcribed_at` | `DateTime(timezone=True)` | Nullable | Timestamp when verified transcript was loaded/saved |
| `analyzed_at` | `DateTime(timezone=True)` | Nullable | Timestamp of last transcript analysis |
| `created_at` | `DateTime(timezone=True)` | Not Null, UTC server default | Creation timestamp |
| `updated_at` | `DateTime(timezone=True)` | Not Null, UTC server default/onupdate | Last update timestamp |

#### `Evaluation` (`evaluations`)

Human interviewer scores and narrative comments for an interview, evaluated against the role rubric.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | Primary Key | Generated UUID |
| `organization_id` | `UUID` | Foreign Key -> `organizations.id`, Not Null, Indexed | Tenant scope |
| `role_id` | `UUID` | Foreign Key -> `roles.id`, Not Null, Indexed | Associated role |
| `interview_id` | `UUID` | Foreign Key -> `interviews.id`, Not Null, Indexed | Associated interview |
| `evaluator_name` | `String(120)` | Not Null | Interviewer identifier |
| `rubric_version` | `Integer` | Not Null, Default `1` | Rubric version used for scoring |
| `scores` | `JSON` / `JSONB` | Not Null, Default `[]` | Array of `RubricScoreEntry` (`competency_key`, `competency_name`, `score` 1..4, `notes`) |
| `comments` | `Text` | Not Null | Narrative evaluator feedback text |
| `submitted_at` | `DateTime(timezone=True)` | Nullable | Evaluation submission timestamp |
| `created_at` | `DateTime(timezone=True)` | Not Null, UTC server default | Creation timestamp |
| `updated_at` | `DateTime(timezone=True)` | Not Null, UTC server default/onupdate | Last update timestamp |

#### `EvaluationComparison` (`evaluation_comparisons`)

Cross-candidate comparison record linking two interviews and their evaluations against the same role rubric.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | Primary Key | Generated UUID |
| `organization_id` | `UUID` | Foreign Key -> `organizations.id`, Not Null, Indexed | Tenant scope |
| `role_id` | `UUID` | Foreign Key -> `roles.id`, Not Null, Indexed | Shared role |
| `primary_interview_id` | `UUID` | Foreign Key -> `interviews.id`, Not Null, Indexed | First candidate interview |
| `secondary_interview_id` | `UUID` | Foreign Key -> `interviews.id`, Not Null, Indexed | Second candidate interview |
| `primary_evaluation_id` | `UUID` | Foreign Key -> `evaluations.id`, Not Null | First candidate evaluation |
| `secondary_evaluation_id` | `UUID` | Foreign Key -> `evaluations.id`, Not Null | Second candidate evaluation |
| `rubric_version` | `Integer` | Not Null | Shared rubric version |
| `summary` | `Text` | Not Null | Neutral summary of comparison results; never asserts discrimination |
| `aligned_competencies` | `JSON` / `JSONB` | Not Null, Default `[]` | Array of competency keys/descriptions where feedback aligns with transcript evidence |
| `discrepancy_count` | `Integer` | Not Null, Default `0` | Count of comparison findings generated |
| `ai_provider` | `String(40)` | Not Null | `"groq"` |
| `ai_model` | `String(120)` | Not Null | Model identifier used for comparison |
| `created_at` | `DateTime(timezone=True)` | Not Null, UTC server default | Creation timestamp |
| `updated_at` | `DateTime(timezone=True)` | Not Null, UTC server default/onupdate | Last update timestamp |

### 4.4 Stage 3 Domain Table (Prompt 4)

#### `DecisionRecord` (`decision_records`)

Persists an auditable, versioned post-evaluation decision record compiled strictly from stored role criteria, rubric version, transcript evidence, human scores, evaluator comments, and Stage 1/2 findings. Requires explicit human sign-off before unlocking candidate-facing explanations.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | Primary Key | Generated UUID |
| `organization_id` | `UUID` | Foreign Key -> `organizations.id`, Not Null, Indexed | Tenant scope |
| `role_id` | `UUID` | Foreign Key -> `roles.id`, Not Null, Indexed | Associated role |
| `candidate_id` | `UUID` | Foreign Key -> `candidates.id`, Not Null, Indexed | Associated candidate (no protected attributes) |
| `interview_id` | `UUID` | Foreign Key -> `interviews.id`, Not Null, Indexed | Associated interview |
| `evaluation_id` | `UUID` | Foreign Key -> `evaluations.id`, Nullable, Indexed | Associated evaluation (nullable if evaluation missing) |
| `comparison_id` | `UUID` | Foreign Key -> `evaluation_comparisons.id`, Nullable, Indexed | Optional associated paired comparison |
| `rubric_version` | `Integer` | Not Null, Default `1` | Snapshot of `role.rubric_version` at compilation |
| `record_version` | `Integer` | Not Null, Default `1` | Increments on every human sign-off or revision |
| `status` | `String(40)` | Not Null, Default `"draft"`, Indexed | `"draft"`, `"approved"`, or `"changes_requested"` |
| `compiled_snapshot` | `JSON` / `JSONB` | Not Null | Compiled role criteria, rubric, candidate baseline, transcript evidence, human scores, and comments |
| `missing_evidence` | `JSON` / `JSONB` | Not Null, Default `[]` | Array of deterministic `MissingEvidenceItem` flags |
| `rationale_draft` | `JSON` / `JSONB` | Not Null | Structured `DecisionRationaleDraft` grounded strictly in stored evidence |
| `candidate_facing_summary` | `Text` | Not Null | Draft explanation for candidate sharing; locked until human approval |
| `candidate_explanation_approved` | `Boolean` | Not Null, Default `false` | Set `true` only when human reviewer approves sharing |
| `reviewed_by` | `String(120)` | Nullable | Human reviewer identifier from latest sign-off |
| `reviewed_at` | `DateTime(timezone=True)` | Nullable | Latest sign-off UTC timestamp |
| `review_notes` | `Text` | Nullable | Human sign-off or revision request rationale |
| `ai_provider` | `String(40)` | Not Null | `"groq"` |
| `ai_model` | `String(120)` | Not Null | Model identifier used for rationale draft |
| `created_at` | `DateTime(timezone=True)` | Not Null, UTC server default | Creation timestamp |
| `updated_at` | `DateTime(timezone=True)` | Not Null, UTC server default/onupdate | Last update timestamp |

### 4.5 Workforce Equity Domain Tables (Prompt 5)

Voluntarily self-reported demographic fields live **exclusively** in these aggregate workforce analytics tables and are strictly isolated from Stage 1–3 `candidates`, `interviews`, `evaluations`, and candidate-evaluation AI prompts.

#### `WorkforceEmployee` (`workforce_employees`)

Synthetic employee compensation, level, promotion, and retention records powering deterministic pay-gap and representation metrics.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | Primary Key | Generated UUID |
| `organization_id` | `UUID` | Foreign Key -> `organizations.id`, Not Null, Indexed | Tenant scope |
| `snapshot_period` | `String(40)` | Not Null, Indexed | Reporting period (e.g., `"2026-Q4"`) |
| `employee_code` | `String(64)` | Not Null, Indexed | Unique within `(organization_id, snapshot_period, employee_code)` |
| `department` | `String(120)` | Not Null, Indexed | e.g., `"Engineering"`, `"Product"`, `"Go-To-Market"`, `"People & Operations"` |
| `job_family` | `String(120)` | Not Null, Indexed | e.g., `"Software Engineering"`, `"Product Management"`, `"Enterprise Sales"` |
| `level` | `String(40)` | Not Null, Indexed | Organizational band (e.g., `"L3"`, `"L4"`, `"L5"`, `"L6"`, `"L7+"`) |
| `level_rank` | `Integer` | Not Null | Deterministic numeric sort order (`3`, `4`, `5`, `6`, `7`) |
| `is_leadership` | `Boolean` | Not Null, Default `false`, Indexed | `true` for leadership levels (`L6`, `L7+`) |
| `demographic_group` | `String(80)` | Nullable, Indexed | Voluntarily self-reported group (e.g., `"Women"`, `"Men"`, `"Non-binary / Other"`) or `null` when undisclosed |
| `demographic_reported` | `Boolean` | Not Null, Default `true` | `false` when employee opted out / undisclosed |
| `base_salary` | `Numeric(12, 2)` | Nullable | Annualized base salary in USD (`null` models missing compensation data) |
| `total_compensation` | `Numeric(12, 2)` | Nullable | Annualized total compensation in USD (`null` models missing compensation data) |
| `tenure_years` | `Numeric(5, 2)` | Not Null, Default `0` | Years of tenure in role/company |
| `promoted_in_period` | `Boolean` | Not Null, Default `false` | Whether promoted during `snapshot_period` |
| `retained_in_period` | `Boolean` | Not Null, Default `true` | Whether retained through end of `snapshot_period` |
| `is_demo` | `Boolean` | Not Null, Default `true` | Marks synthetic demo record |
| `created_at` | `DateTime(timezone=True)` | Not Null, UTC server default | Creation timestamp |
| `updated_at` | `DateTime(timezone=True)` | Not Null, UTC server default/onupdate | Last update timestamp |

#### `HiringFunnelRecord` (`hiring_funnel_records`)

Synthetic hiring-funnel progression records (`applied` -> `screen` -> `onsite` -> `offer` -> `hired`) isolated from individual interview/evaluation records.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | Primary Key | Generated UUID |
| `organization_id` | `UUID` | Foreign Key -> `organizations.id`, Not Null, Indexed | Tenant scope |
| `snapshot_period` | `String(40)` | Not Null, Indexed | Reporting period (e.g., `"2026-Q4"`) |
| `record_code` | `String(64)` | Not Null, Indexed | Unique within `(organization_id, snapshot_period, record_code)` |
| `department` | `String(120)` | Not Null, Indexed | Department filter dimension |
| `job_family` | `String(120)` | Not Null, Indexed | Job family filter dimension |
| `level` | `String(40)` | Not Null, Indexed | Target role level |
| `demographic_group` | `String(80)` | Nullable, Indexed | Voluntarily self-reported demographic group or `null` when undisclosed |
| `demographic_reported` | `Boolean` | Not Null, Default `true` | `false` when undisclosed |
| `stage_applied` | `Boolean` | Not Null, Default `true` | Application received |
| `stage_screen` | `Boolean` | Not Null, Default `false` | Reached initial screen |
| `stage_onsite` | `Boolean` | Not Null, Default `false` | Reached onsite / structured panel |
| `stage_offer` | `Boolean` | Not Null, Default `false` | Received offer |
| `stage_hired` | `Boolean` | NotNull, Default `false` | Accepted offer / hired |
| `is_demo` | `Boolean` | Not Null, Default `true` | Marks synthetic demo record |
| `created_at` | `DateTime(timezone=True)` | Not Null, UTC server default | Creation timestamp |
| `updated_at` | `DateTime(timezone=True)` | Not Null, UTC server default/onupdate | Last update timestamp |

### 4.6 Idempotent Seed Entry Point

- **Command (run from `backend/`):**
  ```bash
  python -m app.seed.run
  ```
- **Behavior:**
  - Repeatable and idempotent: running the command multiple times must not duplicate the `Northstar Technologies` (`slug: "northstar-technologies"`) organization record or create duplicate baseline, hero-demo, or workforce seed records.
  - Upserts/retrieves `Organization(name="Northstar Technologies", slug="northstar-technologies", is_demo=True)` and ensures an initial baseline `AuditEvent` exists for the seeded organization without duplicating it on re-runs.
  - Idempotently seeds Northstar Technologies' Stage 2 Hero Demo and Prompt 5 synthetic workforce dataset (180 `workforce_employees` and 180 `hiring_funnel_records` for `snapshot_period="2026-Q4"`, generated deterministically with a fixed seed, including disclosed/undisclosed coverage, missing-compensation edge cases, and an intentionally small `< 10` cohort to exercise small-cell suppression).
  - Exits with status `0` on success and non-zero with a clear diagnostic message if `DATABASE_URL` is missing or unreachable.

---

## 5. Implemented Stage 1 Endpoints (Prompt 2)

### 5.1 `POST /api/roles/audit`

Ingests a pasted or `.txt` uploaded job description along with role metadata, calls the Groq provider adapter (`AIProvider.generate_structured`) to extract structured criteria and draft findings/rubric, verifies every source excerpt and character span deterministically against `original_description`, and persists the `Role`, `Finding` rows, and an `AuditEvent(action="audited")`.

- **Accepted Content-Types:**
  - `application/json`: `{ "title", "role_family", "seniority", "job_description" }`
  - `multipart/form-data`: form fields `title`, `role_family`, `seniority`, optional `job_description`, and optional `.txt` `file` (`text/plain` or `.txt`, UTF-8, `<= MAX_UPLOAD_MB` MB, non-empty). If both `file` and `job_description` are supplied, `file` takes precedence or returns `400 VALIDATION_ERROR` if invalid.
- **Validation Rules:**
  - `title`: 2–200 characters after trim.
  - `role_family`: 2–120 characters after trim.
  - `seniority`: 2–80 characters after trim.
  - Normalized `job_description`: minimum 50 characters after trim; non-`.txt` uploads, binary/non-UTF-8 files, empty files, or oversized files return `400 VALIDATION_ERROR`.
  - If `GROQ_API_KEY` is missing/placeholder or `AI_PROVIDER != "groq"`, returns `503 CONFIGURATION_ERROR` in the standard error envelope without fabricating AI output.
  - If Groq output contains any finding whose `excerpt` cannot be grounded verbatim in `original_description`, returns `502 AI_PROVIDER_ERROR`.
- **Response (`201 Created`):** `RoleDetailResponse`.

### 5.2 `GET /api/roles`

Lists audited/saved roles for Northstar Technologies ordered by `created_at DESC`.

- **Response (`200 OK`):**
  ```json
  {
    "items": [RoleSummary],
    "total": 1
  }
  ```

### 5.3 `GET /api/roles/{role_id}`

Retrieves a persisted role with original + revised descriptions, extracted criteria, competency map, rubric version, findings, and audit events. Returns `404 NOT_FOUND` if `role_id` does not exist.

- **Response (`200 OK`):** `RoleDetailResponse`.

### 5.4 `POST /api/roles/{role_id}/approve`

Human reviewer approval and save action.

- **Request Body (`application/json`):**
  ```json
  {
    "revised_description": "string",
    "rubric": "RoleRubric | null",
    "reviewer_name": "string",
    "approval_notes": "string | null"
  }
  ```
- **Behavior:**
  - Persists edited `revised_description` (and optional edited `rubric`), sets `status = "approved"`, sets `approved_by`, `approved_at`, and `approval_notes`, increments `rubric_version` when the rubric or revised brief changed from the prior saved state (or on re-approval), and appends `AuditEvent(actor="reviewer:<reviewer_name>", entity_type="role", entity_id="<role_id>", action="approved")`.
- **Response (`200 OK`):** `RoleDetailResponse`.

### 5.5 `GET /api/findings` and `PATCH /api/findings/{finding_id}`

- **`GET /api/findings`**
  - Optional query parameters: `role_id` (UUID), `interview_id` (UUID), `comparison_id` (UUID), `stage` (string), `review_status` (`open | accepted | dismissed | needs_more_evidence`), `severity` (`low | medium | high`).
  - **Response (`200 OK`):** `{ "items": [FindingResponse], "total": int }`.
- **`PATCH /api/findings/{finding_id}`**
  - Request JSON: `{ "review_status": "accepted | dismissed | needs_more_evidence", "review_rationale": "string (min 3 chars)", "reviewed_by": "string (min 2 chars)" }`.
  - Persists review decision and appends `AuditEvent(actor="reviewer:<reviewed_by>", entity_type="finding", entity_id="<finding_id>", action="reviewed")`.
  - **Response (`200 OK`):** `FindingResponse`.

### 5.6 Stage 1 Nested Schema Reference (`snake_case`)

- **`EvidenceSpan` fields** (included on extracted items & findings): `excerpt: string`, `char_start: int`, `char_end: int` (`original_description[char_start:char_end] == excerpt`).
- **`RoleExtractionData`**:
  - `responsibilities`: `Array<{ text, excerpt, char_start, char_end }>`
  - `requirements`: `Array<{ text, classification: "essential" | "preferred", justification_note, excerpt, char_start, char_end }>`
  - `skills`: `Array<{ name, category: "technical" | "domain" | "collaboration" | "leadership", classification: "essential" | "preferred", excerpt, char_start, char_end }>`
  - `ambiguous_wording`: `Array<{ phrase, reason, suggested_clarification, excerpt, char_start, char_end }>`
  - `seniority_assessment`: `{ stated_seniority, observed_signals: string[], alignment: "aligned" | "inflated" | "under_specified" | "mixed", summary }`
- **`CompetencyMapping`**: `{ key, name, description, mapped_requirements: string[], observable_signals: string[] }`
- **`RoleRubric`**: `{ version: int, summary: string, criteria: Array<{ competency_key, competency_name, question_prompt, linked_requirements: string[], scoring_anchors: { level_1_below_bar, level_2_developing, level_3_meets_bar, level_4_exceeds_bar } }> }`
- **`FindingResponse`**: `{ id, role_id, interview_id, evaluation_id, comparison_id, stage, category: "vague" | "duplicated" | "inflated" | "weakly_justified" | "unsupported_judgment" | "subjective_label" | "inconsistent_characterization" | "missing_evidence", severity: "low" | "medium" | "high", source_type, source_record_id, excerpt, char_start, char_end, paired_evidence: PairedEvidenceReference[] | null, rationale, suggested_revision, review_status: "open" | "accepted" | "dismissed" | "needs_more_evidence", review_rationale, reviewed_by, reviewed_at, created_at }`
- **`AuditEventResponse`**: `{ id, actor, entity_type, entity_id, action, details, created_at }`
- **`RoleSummary`**: `{ id, title, role_family, seniority, status: "draft_audited" | "approved", rubric_version, finding_count, open_finding_count, approved_by, approved_at, created_at, updated_at }`
- **`RoleDetailResponse`**: extends `RoleSummary` with `organization_id`, `original_description`, `revised_description`, `ai_provider`, `ai_model`, `approval_notes`, `extracted_data`, `competencies`, `rubric`, `findings`, `audit_events`.

---

## 6. Implemented Stage 2 Endpoints (Prompt 3)

### 6.1 `GET /api/interviews`

Lists persisted candidate interviews for Northstar Technologies (ordered by `created_at ASC`), along with any persisted `EvaluationComparison` records for those interviews (ordered by `created_at DESC`).

- **Optional Query Parameters:** `role_id` (UUID), `candidate_id` (UUID).
- **Response (`200 OK`):** `InterviewListResponse` (`{ "items": [InterviewDetailResponse], "total": int, "comparisons": [EvaluationComparisonResponse] }`).

### 6.2 `POST /api/interviews`

Creates a synthetic/demo candidate, structured interview, and optional initial evaluator assessment linked to an existing `role_id`.

- **Request Body (`application/json`):** `InterviewCreateRequest`:
  ```json
  {
    "role_id": "UUID",
    "candidate": {
      "candidate_code": "string | null (2..64 chars)",
      "display_name": "string (2..120 chars)",
      "qualifications_summary": "string (10..2000 chars)"
    },
    "audio_url": "string | null",
    "question_set": "InterviewQuestion[] | null",
    "reference_transcript": "string (20..50000 chars)",
    "verified_transcript": "string | null (20..50000 chars)",
    "evaluation": {
      "evaluator_name": "string (2..120 chars)",
      "scores": [
        {
          "competency_key": "string",
          "competency_name": "string",
          "score": 3,
          "notes": "string | null"
        }
      ],
      "comments": "string (10..10000 chars)"
    }
  }
  ```
- **Validation & Behavior:**
  - Returns `404 NOT_FOUND` if `role_id` does not exist.
  - Validates `score` in `1..4` and trims/normalizes transcripts (`\r\n` -> `\n`).
  - Defaults `question_set` from `role.rubric.criteria` when omitted.
  - Appends `AuditEvent(actor="system:interview", entity_type="interview", entity_id="<interview_id>", action="created")`.
- **Response (`201 Created`):** `InterviewDetailResponse`.

### 6.3 `POST /api/interviews/hero-demo`

Idempotently loads or creates the Northstar Technologies Stage 2 Hero Scenario:
- Ensures Northstar Technologies `Organization` and an approved `Senior Software Engineer` role with 5 structured rubric criteria exist (or uses the optional `role_id` when supplied; returns `404 NOT_FOUND` if an explicit `role_id` is missing).
- Idempotently ensures two synthetic candidates (**Daniel** `CAND-DANIEL-01` and **Maya** `CAND-MAYA-02`) with equivalent fictional qualifications, identical 5-question `question_set`, identical scripted answers in `reference_transcript`, synthetic `audio_url` paths (`/demo/audio/daniel_sse.wav` and `/demo/audio/maya_sse.wav`), and contrasting seeded `Evaluation` comments (`"confident"` for Daniel vs. `"aggressive"` for Maya for the same technical trade-off behavior).
- Never fabricates AI analysis or comparison findings if they have not been run through Groq.
- **Request Body (`application/json`, optional):** `{ "role_id": "UUID | null" }` (empty body `{}` or omitted body allowed).
- **Response (`200 OK`):** `HeroDemoResponse`:
  ```json
  {
    "role_id": "UUID",
    "role_title": "string",
    "rubric_version": 1,
    "created": true,
    "interviews": ["InterviewDetailResponse"],
    "comparisons": ["EvaluationComparisonResponse"]
  }
  ```

### 6.4 `POST /api/interviews/{interview_id}/transcribe`

Transcript-first MVP step (`TRANSCRIPTION_MODE=verified_transcript`; no live STT dependency). Loads the verified reference transcript fallback into `verified_transcript` and parses `transcript_turns`.

- **Request Body (`application/json`, optional):** `{ "use_reference_fallback": true }` (empty or omitted body allowed).
- **Behavior:**
  - Returns `404 NOT_FOUND` if `interview_id` does not exist.
  - Populates `verified_transcript` from `reference_transcript` when `verified_transcript` is null/empty (or when `use_reference_fallback` is `true` and the transcript has not yet been manually edited, or explicitly requested).
  - Sets `status = "transcribed"` (if `"scheduled"`), sets `transcribed_at`, builds `transcript_turns`, and appends `AuditEvent(actor="system:transcription", entity_type="interview", entity_id="<interview_id>", action="transcribed")`.
- **Response (`200 OK`):** `InterviewDetailResponse`.

### 6.5 `PATCH /api/interviews/{interview_id}/transcript`

Saves human edits to `verified_transcript` before or between analyses.

- **Request Body (`application/json`):**
  ```json
  {
    "verified_transcript": "string (20..50000 chars)",
    "edited_by": "string (2..120 chars, default 'HR Reviewer')"
  }
  ```
- **Behavior:**
  - Returns `404 NOT_FOUND` if `interview_id` does not exist.
  - Normalizes newlines, updates `verified_transcript`, resets `status = "transcribed"`, updates `transcribed_at` and `transcript_turns`, and appends `AuditEvent(actor="reviewer:<edited_by>", entity_type="interview", entity_id="<interview_id>", action="transcript_updated")`.
- **Response (`200 OK`):** `InterviewDetailResponse`.

### 6.6 `POST /api/interviews/{interview_id}/analyze`

Extracts rubric-mapped competency evidence and transcript-level integrity findings from `verified_transcript` via Groq (`AIProvider.generate_structured`), verifying every excerpt verbatim against `verified_transcript`.

- **Guardrails:**
  - Never passes demographic data, voice pitch, accent, tone, facial expression, or inferred personality to the AI prompt.
  - Returns `400 VALIDATION_ERROR` if `verified_transcript` is empty/not yet loaded.
  - Returns `503 CONFIGURATION_ERROR` if `GROQ_API_KEY` is missing/placeholder or `AI_PROVIDER != "groq"`.
  - Runs at most 1 bounded retry if any extracted excerpt cannot be grounded verbatim in `verified_transcript`; returns `502 AI_PROVIDER_ERROR` if still ungrounded.
- **Persistence:**
  - Updates `interview.extracted_evidence`, `interview.status = "analyzed"`, `ai_provider`, `ai_model`, `analyzed_at`.
  - Replaces prior AI-generated `stage="evaluation_integrity", source_type="interview_transcript", interview_id=interview.id` findings and inserts verified `Finding` rows.
  - Appends `AuditEvent(actor="system:ai", entity_type="interview", entity_id="<interview_id>", action="analyzed")`.
- **Response (`200 OK`):** `InterviewDetailResponse`.

### 6.7 `POST /api/evaluations/compare`

Compares two candidates' evaluator feedback and rubric scores against their verified interview transcripts for the same role, flagging potential evaluation inconsistencies (unsupported judgments, subjective labels, inconsistent characterizations) with paired verbatim source excerpts.

- **Request Body (`application/json`):**
  ```json
  {
    "role_id": "UUID | null",
    "primary_interview_id": "UUID",
    "secondary_interview_id": "UUID",
    "primary_evaluation_id": "UUID | null",
    "secondary_evaluation_id": "UUID | null"
  }
  ```
- **Validation & Guardrails:**
  - `primary_interview_id` and `secondary_interview_id` must differ (`400 VALIDATION_ERROR`).
  - Both interviews must exist (`404 NOT_FOUND`), share the same `role_id` (and match `payload.role_id` if provided, else `400 VALIDATION_ERROR`), have non-empty `verified_transcript` (`400 VALIDATION_ERROR`), and have an associated `Evaluation` (`400 VALIDATION_ERROR` / `404 NOT_FOUND`).
  - Returns `503 CONFIGURATION_ERROR` if `GROQ_API_KEY` is missing/placeholder.
  - Prompts explicitly require flagging **potential evaluation inconsistencies** for human review—never asserting proof of discrimination or inferring protected attributes.
  - Deterministic span verification verifies all 4 paired excerpts on every finding against `primary_evaluation.comments`, `secondary_evaluation.comments`, `primary_interview.verified_transcript`, and `secondary_interview.verified_transcript`. Single bounded retry, then `502 AI_PROVIDER_ERROR`.
- **Persistence:**
  - Creates an `EvaluationComparison` record and verified `Finding` rows (`stage="evaluation_integrity"`, `source_type="paired_evaluation_comparison"`, `source_record_id=str(comparison.id)`, `comparison_id=comparison.id`, `paired_evidence=[4 PairedEvidenceReference items]`).
  - Appends `AuditEvent(actor="system:ai", entity_type="evaluation_comparison", entity_id="<comparison_id>", action="compared")`.
- **Response (`201 Created`):** `EvaluationComparisonResponse`.

### 6.8 Stage 2 Nested Schema Reference (`snake_case`)

- **`CandidateSummary`**: `{ id, role_id, candidate_code, display_name, qualifications_summary, is_demo, created_at }`
- **`InterviewQuestion`**: `{ question_index: int, competency_key: string, competency_name: string, prompt: string }`
- **`TranscriptTurn`**: `{ speaker: string, question_index: int | null, competency_key: string | null, text: string, char_start: int, char_end: int }`
- **`InterviewEvidenceItem`**: `{ question_index: int, competency_key: string, competency_name: string, summary: string, strength_or_gap: "strength" | "adequate" | "gap" | "unclear", excerpt: string, char_start: int, char_end: int }`
- **`RubricScoreEntry`**: `{ competency_key: string, competency_name: string, score: int (1..4), notes: string | null }`
- **`EvaluationResponse`**: `{ id, role_id, interview_id, evaluator_name, rubric_version, scores: RubricScoreEntry[], comments: string, submitted_at: string | null, created_at: string }`
- **`PairedEvidenceReference`**: `{ label: string, candidate_id: UUID, candidate_name: string, interview_id: UUID, evaluation_id: UUID | null, source_type: "evaluator_comment" | "interview_transcript", source_record_id: string, competency_key: string | null, excerpt: string, char_start: int, char_end: int }`
- **`InterviewDetailResponse`**: `{ id, organization_id, role_id, role_title, rubric_version, status: "scheduled" | "transcribed" | "analyzed", audio_url: string | null, transcription_mode: string, candidate: CandidateSummary, question_set: InterviewQuestion[], reference_transcript: string, verified_transcript: string | null, transcript_turns: TranscriptTurn[], extracted_evidence: InterviewEvidenceItem[], evaluations: EvaluationResponse[], findings: FindingResponse[], ai_provider: string | null, ai_model: string | null, transcribed_at: string | null, analyzed_at: string | null, created_at: string, updated_at: string }`
- **`InterviewListResponse`**: `{ items: InterviewDetailResponse[], total: int, comparisons: EvaluationComparisonResponse[] }`
- **`EvaluationComparisonResponse`**: `{ id, organization_id, role_id, primary_interview_id, secondary_interview_id, primary_evaluation_id, secondary_evaluation_id, primary_candidate_name: string, secondary_candidate_name: string, rubric_version: int, summary: string, aligned_competencies: string[], discrepancy_count: int, ai_provider: string, ai_model: string, findings: FindingResponse[], created_at: string }`

---

## 7. Implemented Stage 3 Endpoints (Prompt 4)

### 7.1 `GET /api/decision-records`

Lists persisted decision records for Northstar Technologies ordered by `created_at DESC`, with live completeness and unresolved-finding counts evaluated from current stored records.

- **Optional Query Parameters:** `role_id` (UUID), `interview_id` (UUID), `candidate_id` (UUID), `status` (`draft | approved | changes_requested`).
- **Response (`200 OK`):** `DecisionRecordListResponse` (`{ "items": [DecisionRecordSummary], "total": int }`).

### 7.2 `POST /api/decision-records`

Compiles stored role criteria and rubric version, candidate baseline summary, verified transcript evidence, human-entered scores, evaluator comments, and Stage 1/2 finding resolutions into a `DecisionRecord`, computes deterministic `missing_evidence` and `unresolved_findings`, and calls Groq (`AIProvider.generate_structured`) strictly with stored non-demographic evidence to draft a structured rationale and candidate-facing summary.

- **Request Body (`application/json`):** `DecisionRecordCreateRequest`:
  ```json
  {
    "interview_id": "UUID",
    "role_id": "UUID | null",
    "evaluation_id": "UUID | null",
    "comparison_id": "UUID | null",
    "generated_by": "string (2..120 chars, default 'HR Reviewer')"
  }
  ```
- **Validation & Guardrails:**
  - Returns `404 NOT_FOUND` if `interview_id` (or an explicitly provided `role_id`, `evaluation_id`, or `comparison_id`) does not exist.
  - Returns `400 VALIDATION_ERROR` if an explicit `role_id`, `evaluation_id`, or `comparison_id` does not belong to `interview_id`.
  - When `evaluation_id` is omitted, attaches the latest `Evaluation` for `interview_id` if present (otherwise `evaluation_id = null` and `missing_evidence` flags the gap).
  - When `comparison_id` is omitted, attaches the latest `EvaluationComparison` involving `interview_id` if present.
  - Returns `503 CONFIGURATION_ERROR` if `GROQ_API_KEY` is missing/placeholder or `AI_PROVIDER != "groq"`.
  - Never passes demographic data, voice pitch, accent, tone, facial expression, or inferred personality to the AI prompt; never selects, rejects, ranks, or recommends candidates; never asserts proof of discrimination.
  - Deterministic grounding check verifies every non-`"missing"` `competency_assessments[i].source_excerpt` verbatim against `interview.verified_transcript` or `evaluation.comments` and populates `char_start` / `char_end`. Runs at most 1 bounded retry; returns `502 AI_PROVIDER_ERROR` if still ungrounded.
- **Persistence:**
  - Inserts `DecisionRecord` with `status = "draft"`, `record_version = 1`, `candidate_explanation_approved = false`.
  - Appends `AuditEvent(actor="reviewer:<generated_by>", entity_type="decision_record", entity_id="<record_id>", action="created")`.
- **Response (`201 Created`):** `DecisionRecordDetailResponse`.

### 7.3 `GET /api/decision-records/{record_id}`

Retrieves a persisted decision record with its compiled evidence snapshot, live-evaluated `missing_evidence`, `unresolved_findings`, `resolved_findings`, `is_complete`, `blocking_reasons`, `rationale_draft`, `candidate_facing_summary`, `candidate_explanation_unlocked` gate, and append-only `audit_events`.

- **Behavior:**
  - Returns `404 NOT_FOUND` if `record_id` does not exist.
  - Re-evaluates `missing_evidence`, `unresolved_findings`, `resolved_findings`, `is_complete`, and `blocking_reasons` from live database state so resolving Stage 1/2 findings or role approval immediately reflects on the record.
- **Response (`200 OK`):** `DecisionRecordDetailResponse`.

### 7.4 `POST /api/decision-records/{record_id}/sign-off`

Human reviewer sign-off gate for approving a decision record (and optionally unlocking the candidate-facing explanation) or requesting revisions.

- **Request Body (`application/json`):** `DecisionRecordSignOffRequest`:
  ```json
  {
    "action": "approve | request_changes",
    "reviewer_name": "string (2..120 chars)",
    "review_notes": "string (3..2000 chars)",
    "rationale_draft": {
      "executive_summary": "string | null (10..3000 chars)",
      "evidence_gaps_note": "string | null (5..2000 chars)"
    },
    "candidate_facing_summary": "string | null (10..5000 chars)",
    "approve_candidate_explanation": true
  }
  ```
- **Validation & Guardrails:**
  - Returns `404 NOT_FOUND` if `record_id` does not exist.
  - Live-evaluates `missing_evidence` and `unresolved_findings` across all linked Stage 1 (`role_id`) and Stage 2 (`interview_id`, `evaluation_id`, `comparison_id`) findings where `review_status` is `"open"` or `"needs_more_evidence"`.
  - **Blocking rule on `action = "approve"`:** If `missing_evidence` is non-empty OR `unresolved_findings` is non-empty, returns `400 VALIDATION_ERROR` with `details: { "blocking_reasons": [...], "missing_evidence": [...], "unresolved_finding_ids": [...] }` and does **not** change `status` to `"approved"`.
  - On valid `action = "approve"`: sets `status = "approved"`, sets `candidate_explanation_approved = payload.approve_candidate_explanation`, updates `reviewed_by`, `reviewed_at`, `review_notes`, applies optional `rationale_draft` (`executive_summary`, `evidence_gaps_note`) and `candidate_facing_summary` edits, increments `record_version += 1`, and appends `AuditEvent(actor="reviewer:<reviewer_name>", entity_type="decision_record", entity_id="<record_id>", action="approved")`.
  - On `action = "request_changes"`: always permitted (even when incomplete), sets `status = "changes_requested"`, sets `candidate_explanation_approved = false`, updates `reviewed_by`, `reviewed_at`, `review_notes`, applies optional text edits, increments `record_version += 1`, and appends `AuditEvent(actor="reviewer:<reviewer_name>", entity_type="decision_record", entity_id="<record_id>", action="changes_requested")`.
- **Response (`200 OK`):** `DecisionRecordDetailResponse`.

### 7.5 Stage 3 Nested Schema Reference (`snake_case`)

- **`DecisionRecordStatus`**: `"draft" | "approved" | "changes_requested"`
- **`MissingEvidenceItem`**: `{ code: string, source: "role" | "transcript" | "evidence" | "evaluation" | "rubric", message: string, blocking: boolean }`
- **`DecisionCompetencyAssessment`**: `{ competency_key: string, competency_name: string, rubric_score: int | null, evidence_summary: string, source_excerpt: string, source_type: "interview_transcript" | "evaluator_comment" | "missing", char_start: int | null, char_end: int | null }`
- **`DecisionRationaleDraft`**: `{ executive_summary: string, competency_assessments: DecisionCompetencyAssessment[], evidence_gaps_note: string }`
- **`DecisionRationaleUpdateInput`**: `{ executive_summary?: string | null, evidence_gaps_note?: string | null }`
- **`DecisionCompiledSnapshot`**: `{ role_title: string, role_family: string, seniority: string, role_status: RoleStatus, rubric_version: int, rubric_summary: string, rubric_criteria: RubricCriterion[], candidate_code: string, candidate_name: string, qualifications_summary: string, interview_status: InterviewStatus, extracted_evidence: InterviewEvidenceItem[], evaluation_id: UUID | null, evaluator_name: string | null, evaluation_scores: RubricScoreEntry[], evaluation_comments: string | null, comparison_id: UUID | null, comparison_summary: string | null }`
- **`DecisionRecordSummary`**: `{ id: UUID, organization_id: UUID, role_id: UUID, role_title: string, candidate_id: UUID, candidate_code: string, candidate_name: string, interview_id: UUID, evaluation_id: UUID | null, comparison_id: UUID | null, rubric_version: int, record_version: int, status: DecisionRecordStatus, is_complete: boolean, missing_evidence_count: int, unresolved_finding_count: int, candidate_explanation_approved: boolean, candidate_explanation_unlocked: boolean, reviewed_by: string | null, reviewed_at: string | null, created_at: string, updated_at: string }`
- **`DecisionRecordDetailResponse`**: extends `DecisionRecordSummary` with `compiled_snapshot: DecisionCompiledSnapshot`, `missing_evidence: MissingEvidenceItem[]`, `blocking_reasons: string[]`, `unresolved_findings: FindingResponse[]`, `resolved_findings: FindingResponse[]`, `rationale_draft: DecisionRationaleDraft`, `candidate_facing_summary: string`, `review_notes: string | null`, `ai_provider: string`, `ai_model: string`, `audit_events: AuditEventResponse[]`
- **`DecisionRecordListResponse`**: `{ items: DecisionRecordSummary[], total: int }`

---

## 8. Implemented Workforce Equity Intelligence Endpoints (Prompt 5)

All numerical metrics in Section 8 are computed **deterministically in Python/SQL** from `workforce_employees` and `hiring_funnel_records`. LLMs must **never** compute counts, rates, means, medians, or pay differences.

### 8.1 Deterministic Formula & Small-Cohort Rules

1. **Threshold (`min_cohort_size`):**
   - Defaults to `settings.min_cohort_size` (`MIN_COHORT_SIZE=10`). Requests may supply `min_cohort_size` (`1 <= min_cohort_size <= 100`) to inspect configurable suppression behavior.
   - A cohort is suppressed whenever its denominator count `< min_cohort_size`:
     - `is_suppressed = (count < min_cohort_size)`
     - `small_cohort_warning = (count < min_cohort_size)`
   - When `is_suppressed == true`, `headcount` / `applied_count` is still disclosed (for sample-size transparency), `suppression_reason` explains the rule (`"Cohort size (n=<count>) is below min_cohort_size=<min_cohort_size>; aggregate metrics suppressed."`), and all derived compensation averages/medians, pay-gap deltas/ratios, representation percentages, promotion/retention rates, and funnel conversion rates for that cohort are set to `null`.
2. **Data Coverage & Missing Values:**
   - `total_records`: total rows matching active filters (`period`, `department`, `job_family`, `level`).
   - `reported_count`: rows where `demographic_reported == true` and `demographic_group` is non-empty.
   - `undisclosed_count`: `total_records - reported_count`.
   - `coverage_pct`: `round((reported_count / total_records) * 100, 2)` when `total_records > 0`, else `0.0`.
   - Rows with `base_salary is null` or `total_compensation is null` are excluded from the corresponding compensation denominator (`base_sample_count` / `comp_sample_count`) and counted in `missing_compensation_count` (rows missing either `base_salary` or `total_compensation`) + `data_quality_notes`.
3. **Reference Group Selection (`reference_group`):**
   - Optional request field `reference_group`. When omitted, uses `"Men"` if present among reported cohorts in scope; otherwise selects the largest reported cohort (ties broken alphabetically).
   - If the reference group itself has `comp_sample_count < min_cohort_size` (or `0`), no pay-gap deltas/ratios can be computed against it (`mean_total_gap_amount = null`, `mean_total_gap_pct = null`, etc., and a data-quality note is emitted). Same check applies to `base_sample_count < min_cohort_size` for base salary gaps.
4. **Pay-Gap Formulas (Descriptive Comparison Group $G$ vs. Reference Group $R$):**
   - `mean = round(sum(values) / len(values), 2)` (when `len(values) > 0` and not suppressed, else `null`).
   - `median = round(statistics.median(values), 2)` (when `len(values) > 0` and not suppressed, else `null`).
   - `mean_gap_amount = round(mean_G - mean_R, 2)` (negative means group $G$ earns less than $R$).
   - `mean_gap_pct = round(((mean_G - mean_R) / mean_R) * 100, 2)` when `mean_R > 0`, else `null`.
   - `pay_ratio_mean = round(mean_G / mean_R, 4)` when `mean_R > 0`, else `null`.
   - `median_gap_amount = round(median_G - median_R, 2)`.
   - `median_gap_pct = round(((median_G - median_R) / median_R) * 100, 2)` when `median_R > 0`, else `null`.
   - `pay_ratio_median = round(median_G / median_R, 4)` when `median_R > 0`, else `null`.
   - Computed separately for **total compensation** (primary) and **base salary** (secondary).
5. **Like-for-Like `(job_family, level)` Rules:**
   - Groups employees by `(job_family, level)` sorted by `job_family ASC, level_rank ASC, level ASC`.
   - Within each cell, a group comparison against `reference_group` is unsuppressed **only** when **both** the comparison group's `comp_sample_count >= min_cohort_size` **and** the reference group's `comp_sample_count >= min_cohort_size` in that same `(job_family, level)` cell.
   - **Weighted Like-for-Like Summary (`weighted_like_for_like_gaps`):** For each non-reference group across all unsuppressed `(job_family, level)` cells where both $G$ and $R$ meet `min_cohort_size`, computes the headcount-weighted average of cell-level `mean_gap_pct` and `median_gap_pct` (weighted by `cell_group_comp_sample_count`), reporting `eligible_cell_count`, `eligible_headcount`, and `suppressed_cell_count`. Returns `null` gap values when `eligible_cell_count == 0`.
6. **Representation, Promotion, Retention & Hiring-Funnel Formulas:**
   - **Representation by Level:** For each `level` (ordered by `level_rank ASC`), plus an aggregated `leadership_summary` (`is_leadership == true`):
     - `share_of_level_pct = round((group_headcount / level_total_headcount) * 100, 2)` (when not suppressed and `level_total_headcount > 0`, else `null`).
     - `share_of_reported_pct = round((group_headcount / level_reported_headcount) * 100, 2)` (when not suppressed and `level_reported_headcount > 0`, else `null`).
   - **Promotion & Retention:** Per reported demographic group (plus an `"All Employees"` or `"Overall"` summary or explicit group rows):
     - `promotion_rate_pct = round((promoted_count / headcount) * 100, 2)` (when `headcount >= min_cohort_size`, else `null`).
     - `retention_rate_pct = round((retained_count / headcount) * 100, 2)` (when `headcount >= min_cohort_size`, else `null`).
   - **Hiring Funnel:** Stages `applied` -> `screen` -> `onsite` -> `offer` -> `hired` per reported group:
     - Cohort is suppressed when `applied_count < min_cohort_size`.
     - Each stage conversion rate (`applied_to_screen_pct`, `screen_to_onsite_pct`, `onsite_to_offer_pct`, `offer_to_hired_pct`, `applied_to_hired_pct`) equals `round((numerator / denominator) * 100, 2)` **only** when `not is_suppressed` **and** `denominator >= min_cohort_size` (and `denominator > 0`); otherwise `null` (protecting small downstream stage cells and preventing division by zero).

### 8.2 `POST /api/workforce/pay-gap`

Computes deterministic raw and like-for-like compensation metrics across `workforce_employees` for Northstar Technologies.

- **Request Body (`application/json`, all fields optional; `{}` allowed):** `WorkforceAnalyticsRequest`:
  ```json
  {
    "period": "string | null",
    "department": "string | null",
    "job_family": "string | null",
    "level": "string | null",
    "reference_group": "string | null",
    "min_cohort_size": "integer | null (1..100, defaults to MIN_COHORT_SIZE=10)"
  }
  ```
- **Response (`200 OK`):** `PayGapAnalyticsResponse` (`snake_case`):
  ```json
  {
    "is_synthetic": true,
    "synthetic_notice": "string",
    "descriptive_disclaimer": "string",
    "period": "string | null",
    "filters": { "period": null, "department": null, "job_family": null, "level": null },
    "available_filters": {
      "periods": ["2026-Q4"],
      "departments": ["Engineering"],
      "job_families": ["Software Engineering"],
      "levels": ["L3", "L4", "L5", "L6", "L7+"],
      "demographic_groups": ["Men", "Women", "Non-binary / Other"]
    },
    "min_cohort_size": 10,
    "reference_group": "string | null",
    "data_coverage": {
      "total_records": 180,
      "reported_count": 168,
      "undisclosed_count": 12,
      "coverage_pct": 93.33,
      "missing_compensation_count": 2,
      "suppressed_cohort_count": 1,
      "data_quality_notes": ["string"]
    },
    "raw_groups": ["PayGapGroupMetric"],
    "like_for_like_cells": ["LikeForLikeCellMetric"],
    "weighted_like_for_like_gaps": ["WeightedLikeForLikeGap"]
  }
  ```

### 8.3 `POST /api/workforce/representation`

Computes deterministic leadership representation by organizational level, promotion rates, retention rates, and hiring-funnel stage conversion across `workforce_employees` and `hiring_funnel_records`.

- **Request Body (`application/json`, all fields optional; `{}` allowed):** `WorkforceAnalyticsRequest`.
- **Response (`200 OK`):** `RepresentationAnalyticsResponse` (`snake_case`):
  ```json
  {
    "is_synthetic": true,
    "synthetic_notice": "string",
    "descriptive_disclaimer": "string",
    "period": "string | null",
    "filters": { "period": null, "department": null, "job_family": null, "level": null },
    "available_filters": {
      "periods": ["2026-Q4"],
      "departments": ["Engineering"],
      "job_families": ["Software Engineering"],
      "levels": ["L3", "L4", "L5", "L6", "L7+"],
      "demographic_groups": ["Men", "Women", "Non-binary / Other"]
    },
    "min_cohort_size": 10,
    "employee_coverage": "WorkforceDataCoverage",
    "funnel_coverage": "WorkforceDataCoverage",
    "representation_by_level": ["LevelRepresentationRow"],
    "leadership_summary": "LeadershipRepresentationSummary",
    "progression_and_retention": ["ProgressionRetentionMetric"],
    "hiring_funnel": ["HiringFunnelGroupMetric"]
  }
  ```

### 8.4 `POST /api/workforce/explain`

Optional plain-language narrative summary generated via Groq (`AIProvider.generate_structured`) **strictly from already-computed deterministic aggregate metrics and data-coverage notes**—never from raw employee records and never performing arithmetic in the LLM.

- **Request Body (`application/json`, all fields optional; `{}` allowed):** `WorkforceAnalyticsRequest`.
- **Validation & Guardrails:**
  - Computes `PayGapAnalyticsResponse` and `RepresentationAnalyticsResponse` deterministically in Python/SQL first.
  - Passes only aggregate metrics, counts, suppression flags, and data-quality notes to Groq (zero individual employee/candidate rows).
  - Returns `503 CONFIGURATION_ERROR` if `GROQ_API_KEY` is missing/placeholder or `AI_PROVIDER != "groq"`.
  - Appends `AuditEvent(actor="system:ai", entity_type="workforce_analytics", entity_id="<period_or_all>", action="explained")`.
- **Response (`200 OK`):** `WorkforceExplainResponse`:
  ```json
  {
    "is_synthetic": true,
    "synthetic_notice": "string",
    "descriptive_disclaimer": "string",
    "summary": "string",
    "key_observations": ["string"],
    "data_limitations": ["string"],
    "recommended_follow_ups": ["string"],
    "min_cohort_size": 10,
    "ai_provider": "groq",
    "ai_model": "string"
  }
  ```

### 8.5 Workforce Equity Nested Schema Reference (`snake_case`)

- **`WorkforceFilterState`**: `{ period: string | null, department: string | null, job_family: string | null, level: string | null }`
- **`WorkforceAvailableFilters`**: `{ periods: string[], departments: string[], job_families: string[], levels: string[], demographic_groups: string[] }`
- **`WorkforceDataCoverage`**: `{ total_records: int, reported_count: int, undisclosed_count: int, coverage_pct: float, missing_compensation_count: int, suppressed_cohort_count: int, data_quality_notes: string[] }`
- **`PayGapGroupMetric`**: `{ demographic_group: string, headcount: int, base_sample_count: int, comp_sample_count: int, is_reference: boolean, is_suppressed: boolean, small_cohort_warning: boolean, suppression_reason: string | null, mean_base_salary: float | null, median_base_salary: float | null, mean_total_compensation: float | null, median_total_compensation: float | null, mean_base_gap_amount: float | null, mean_base_gap_pct: float | null, pay_ratio_base_mean: float | null, median_base_gap_amount: float | null, median_base_gap_pct: float | null, pay_ratio_base_median: float | null, mean_total_gap_amount: float | null, mean_total_gap_pct: float | null, pay_ratio_total_mean: float | null, median_total_gap_amount: float | null, median_total_gap_pct: float | null, pay_ratio_total_median: float | null }`
- **`LikeForLikeCellGroupComparison`**: `{ demographic_group: string, headcount: int, base_sample_count: int, comp_sample_count: int, is_reference: boolean, is_suppressed: boolean, small_cohort_warning: boolean, suppression_reason: string | null, mean_total_compensation: float | null, median_total_compensation: float | null, mean_base_salary: float | null, median_base_salary: float | null, mean_total_gap_amount: float | null, mean_total_gap_pct: float | null, pay_ratio_total_mean: float | null, median_total_gap_amount: float | null, median_total_gap_pct: float | null, pay_ratio_total_median: float | null }`
- **`LikeForLikeCellMetric`**: `{ job_family: string, level: string, level_rank: int, total_headcount: int, reported_headcount: int, reference_group: string | null, reference_comp_sample_count: int, groups: LikeForLikeCellGroupComparison[] }`
- **`WeightedLikeForLikeGap`**: `{ demographic_group: string, eligible_cell_count: int, suppressed_cell_count: int, eligible_headcount: int, weighted_mean_total_gap_pct: float | null, weighted_median_total_gap_pct: float | null, weighted_mean_base_gap_pct: float | null, weighted_median_base_gap_pct: float | null }`
- **`LevelGroupRepresentation`**: `{ demographic_group: string, headcount: int, is_suppressed: boolean, small_cohort_warning: boolean, suppression_reason: string | null, share_of_level_pct: float | null, share_of_reported_pct: float | null }`
- **`LevelRepresentationRow`**: `{ level: string, level_rank: int, is_leadership: boolean, total_headcount: int, reported_headcount: int, undisclosed_count: int, groups: LevelGroupRepresentation[] }`
- **`LeadershipRepresentationSummary`**: `{ total_leadership_headcount: int, reported_leadership_headcount: int, undisclosed_leadership_count: int, leadership_share_of_workforce_pct: float, groups: LevelGroupRepresentation[] }`
- **`ProgressionRetentionMetric`**: `{ demographic_group: string, headcount: int, promoted_count: int, retained_count: int, is_suppressed: boolean, small_cohort_warning: boolean, suppression_reason: string | null, promotion_rate_pct: float | null, retention_rate_pct: float | null }`
- **`HiringFunnelGroupMetric`**: `{ demographic_group: string, applied_count: int, screen_count: int, onsite_count: int, offer_count: int, hired_count: int, is_suppressed: boolean, small_cohort_warning: boolean, suppression_reason: string | null, applied_to_screen_pct: float | null, screen_to_onsite_pct: float | null, onsite_to_offer_pct: float | null, offer_to_hired_pct: float | null, applied_to_hired_pct: float | null }`

---

## 9. Environment Variable Contract

Secrets must remain server-side only and must never be committed to Git. `.env.example` files contain placeholders only.

### 9.1 Backend (`backend/.env.example`)

| Variable | Required | Default / Placeholder | Purpose |
|---|---|---|---|
| `APP_ENV` | Yes | `development` | Runtime environment (`development`, `test`, `production`) |
| `DEMO_MODE` | Yes | `true` | Enables synthetic demo banner/mode indicators |
| `CORS_ORIGINS` | Yes | `http://localhost:3000` | Comma-separated allowed frontend origins |
| `DATABASE_URL` | Yes (for DB/seed) | `postgresql+psycopg://postgres:YOUR_DB_PASSWORD@YOUR_HOST:5432/postgres` | SQLAlchemy PostgreSQL connection string (Supabase) |
| `SUPABASE_URL` | Optional (MVP storage) | `https://YOUR_PROJECT_REF.supabase.co` | Supabase project URL |
| `SUPABASE_SECRET_KEY` | Optional (MVP storage) | `sb_secret_REPLACE_ME` | Server-side Supabase secret key (never expose to frontend) |
| `SUPABASE_STORAGE_BUCKET` | Optional (MVP storage) | `clara-demo-assets` | Private bucket name for uploaded/demo assets |
| `AI_PROVIDER` | Yes | `groq` | Active AI provider adapter identifier (`groq`) |
| `GROQ_API_KEY` | Yes (for AI endpoints) | `your_groq_api_key_here` | Server-side Groq API key |
| `GROQ_MODEL` | Yes | `openai/gpt-oss-120b` | Default Groq model passed to the official `groq` Python SDK |
| `GROQ_BASE_URL` | Yes | `https://api.groq.com/openai/v1` | Groq API base URL |
| `TRANSCRIPTION_MODE` | Yes | `verified_transcript` | Transcript-first mode for MVP |
| `MAX_UPLOAD_MB` | Yes | `15` | Upload file-size cap in megabytes |
| `MIN_COHORT_SIZE` | Yes | `10` | Minimum cohort size before small-cell warning/suppression |

> **AI Stack Constraint:** Use **only** the official `groq` Python SDK and Groq configuration variables above. **Do NOT add Gemini packages or Gemini environment variables** (such as `google-genai`, `google-generativeai`, or `GEMINI_API_KEY`).

### 9.2 Frontend (`frontend/.env.example`)

| Variable | Required | Default / Placeholder | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | Yes | `http://localhost:8000` | Base URL for the FastAPI backend |
| `NEXT_PUBLIC_DEMO_MODE` | Yes | `true` | Displays synthetic demo data disclosure in the UI |

> **Security Constraint:** Never place `GROQ_API_KEY`, `DATABASE_URL`, or `SUPABASE_SECRET_KEY` in `frontend/.env*` or prefix any secret with `NEXT_PUBLIC_`.
