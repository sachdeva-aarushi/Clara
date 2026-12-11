# Clara API & Cross-Layer Contracts

> **Status:** Foundation Baseline (Prompt 1)  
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

### 4.2 Idempotent Seed Entry Point

- **Command (run from `backend/`):**
  ```bash
  python -m app.seed.run
  ```
- **Behavior:**
  - Repeatable and idempotent: running the command multiple times must not duplicate the `Northstar Technologies` (`slug: "northstar-technologies"`) organization record or create duplicate baseline seed records.
  - Upserts/retrieves `Organization(name="Northstar Technologies", slug="northstar-technologies", is_demo=True)` and ensures an initial baseline `AuditEvent` exists for the seeded organization without duplicating it on re-runs.
  - Exits with status `0` on success and non-zero with a clear diagnostic message if `DATABASE_URL` is missing or unreachable.

---

## 5. Planned Route Surface (Reserved / Upcoming — Prompts 2–5)

The routes below are **reserved** in accordance with `AGENT.md` Section 5. They are **not** implemented in the Prompt 1 foundation and will be specified with full request/response schemas as each stage is built.

### Stage 1 — Role Integrity (Prompt 2)
- `POST /api/roles/audit` — Ingest pasted or `.txt` uploaded job description + role metadata; extract requirements, flag vague/duplicated/inflated criteria with exact source spans, map to competencies, and generate rubric + revised brief.
- `GET /api/roles/{role_id}` — Retrieve persisted role, extracted requirements, rubric version, and linked findings.

### Stage 2 — Evaluation Integrity (Prompt 3)
- `POST /api/interviews` — Create or load an interview record for a candidate and approved role rubric.
- `POST /api/interviews/{interview_id}/transcribe` — MVP loads the verified reference transcript fallback (`TRANSCRIPTION_MODE=verified_transcript`; no live STT dependency).
- `POST /api/interviews/{interview_id}/analyze` — Extract transcript evidence mapped to rubric questions and competencies.
- `POST /api/evaluations/compare` — Compare interviewer feedback across candidates (e.g., Daniel vs. Maya) against shared rubric evidence and flag potential evaluation inconsistencies with paired source excerpts.

### Cross-Stage Findings (Prompts 2–4)
- `GET /api/findings` — List evidence-linked findings filtered by stage, entity, status, or severity.
- `PATCH /api/findings/{finding_id}` — Record human review decision (`accepted`, `dismissed`, `needs_more_evidence`) with required rationale and append-only `AuditEvent`.

### Stage 3 — Decision Transparency (Prompt 4)
- `POST /api/decision-records` — Compile role/rubric version, transcript evidence, human scores, interviewer comments, findings, and evidence-grounded rationale draft.
- `GET /api/decision-records/{record_id}` — Retrieve decision record and audit trail for review, sign-off, and printable/export view.

### Workforce Equity Intelligence (Prompt 5)
- `POST /api/workforce/pay-gap` — Compute deterministic Python/SQL raw and like-for-like compensation metrics with cohort counts and small-cell rules (`MIN_COHORT_SIZE=10`).
- `POST /api/workforce/representation` — Compute deterministic leadership representation by level, promotion rates, retention, and hiring-funnel conversion metrics.

---

## 6. Environment Variable Contract

Secrets must remain server-side only and must never be committed to Git. `.env.example` files contain placeholders only.

### 6.1 Backend (`backend/.env.example`)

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

### 6.2 Frontend (`frontend/.env.example`)

| Variable | Required | Default / Placeholder | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | Yes | `http://localhost:8000` | Base URL for the FastAPI backend |
| `NEXT_PUBLIC_DEMO_MODE` | Yes | `true` | Displays synthetic demo data disclosure in the UI |

> **Security Constraint:** Never place `GROQ_API_KEY`, `DATABASE_URL`, or `SUPABASE_SECRET_KEY` in `frontend/.env*` or prefix any secret with `NEXT_PUBLIC_`.
