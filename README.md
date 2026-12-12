# Clara — AI Hiring-Integrity Agent

> **Synthetic Demo & Scope Disclosure:** All organizations (**Northstar Technologies**), job descriptions, candidates (**Daniel**, **Maya**, and funnel cohorts), interview transcripts, synthetic voice/audio assets, interviewer comments, employee compensation records, and hiring-funnel counts in Clara are **100% synthetic demo data**. Clara is a hackathon MVP review and assurance layer around human decisions—it does **not** claim production certification, live ATS/HRIS or enterprise SSO integration, or jurisdiction-specific legal compliance, and must never be represented as automated proof of discrimination or unlawful conduct.

Clara connects four stages into one evidence-grounded workflow:

1. **Role Integrity** (`/role-integrity`) — Pre-recruitment job description audit, exact evidence-span extraction, competency rubric generation, and human approval.
2. **Evaluation Integrity** (`/evaluation-integrity`) — Transcript-first interview analysis, optional synthetic audio playback with verified transcript fallback, and cross-candidate evaluator feedback consistency review (Daniel vs. Maya hero scenario).
3. **Decision Transparency** (`/decision-records`) — Evidence-compiled decision records, missing-evidence/unresolved-finding blocking gates, human sign-off before candidate-facing explanation unlock, append-only audit trail, and print/export view.
4. **Workforce Equity Intelligence** (`/workforce-equity`) — Deterministic Python/SQL pay-gap (raw & like-for-like), leadership representation, progression/retention, and hiring-funnel analytics with configurable small-cohort suppression (`MIN_COHORT_SIZE=10`).

---

## Repository Structure

```text
Clara/
├── backend/                  # FastAPI, Pydantic, SQLAlchemy, Alembic, Groq adapter, Pytest
│   ├── app/
│   │   ├── api/              # FastAPI routers (/api/health, roles, interviews, evaluations, findings, decision-records, workforce)
│   │   ├── core/             # Settings, global error envelope, CORS config
│   │   ├── db/               # SQLAlchemy engine, Base, session dependency
│   │   ├── models/           # ORM models (Organization, Role, Candidate, Interview, Evaluation, Finding, DecisionRecord, Workforce*, AuditEvent)
│   │   ├── schemas/          # Pydantic request/response contracts
│   │   ├── seed/             # Idempotent Northstar Technologies seed CLI (`python -m app.seed.run`)
│   │   └── services/         # Domain services, deterministic analytics, and Groq AI adapter
│   ├── alembic/              # Database migrations (`0001` through `0005`)
│   ├── tests/                # Pytest + HTTPX test suite (unit, contract, and E2E demo path)
│   ├── .env.example          # Backend environment template (Groq + PostgreSQL/Supabase)
│   └── requirements.txt
├── frontend/                 # Next.js App Router, React, TypeScript, Tailwind CSS, Recharts
│   ├── src/
│   │   ├── app/              # Workspace routes (`/`, `/role-integrity`, `/evaluation-integrity`, `/decision-records`, `/workforce-equity`)
│   │   ├── components/       # Layout shell and stage UI components
│   │   ├── lib/api/          # Typed FastAPI client
│   │   └── types/            # TypeScript contracts mirroring backend Pydantic schemas
│   ├── public/demo/audio/    # Optional synthetic demo audio assets
│   └── .env.example          # Frontend environment template
├── docs/
│   ├── api-contracts.md      # Cross-layer API, error envelope, DB, and env contract
│   └── synthetic-data.md     # Synthetic Northstar Technologies dataset specification
├── AGENT.md                  # Product scope, architecture, visual tokens, and guardrails
└── README.md
```

---

## Prerequisites

- **Python** 3.10+ (with `venv`)
- **Node.js** 20+ and `npm`
- **PostgreSQL** (Supabase PostgreSQL connection string for local or deployed persistence)
- **Groq API Key** (required for AI-backed Role Audit, Interview Analysis, Evaluation Comparison, Decision Rationale Drafting, and Workforce Narrative Explain; `GET /api/health` and deterministic Workforce Equity metrics work without a key and report `ai.configured: false`)

---

## Environment Configuration

Copy the `.env.example` templates and supply local values. **Never commit `.env` or `.env.local` files.**

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env`:

- `APP_ENV=development`
- `DEMO_MODE=true`
- `CORS_ORIGINS=http://localhost:3000`
- `DATABASE_URL=postgresql+psycopg://postgres:YOUR_DB_PASSWORD@YOUR_HOST:5432/postgres`
- `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET` (server-side only; optional in local MVP)
- **AI Provider (Groq only — do NOT add Gemini packages or variables):**
  - `AI_PROVIDER=groq`
  - `GROQ_API_KEY=your_groq_api_key_here`
  - `GROQ_MODEL=openai/gpt-oss-120b`
  - `GROQ_BASE_URL=https://api.groq.com/openai/v1`
- `TRANSCRIPTION_MODE=verified_transcript`
- `MAX_UPLOAD_MB=15`
- `MIN_COHORT_SIZE=10`

### Frontend (`frontend/.env.local`)

Copy `frontend/.env.example` to `frontend/.env.local`:

- `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000`
- `NEXT_PUBLIC_DEMO_MODE=true`

> **Security Note:** Never expose `GROQ_API_KEY`, `DATABASE_URL`, or `SUPABASE_SECRET_KEY` in `frontend/` or any `NEXT_PUBLIC_*` variable.

---

## Local Setup, Migrations, Seed & Run

### 1. Backend Setup (`backend/`)

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

**macOS / Linux:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 2. Run Database Migrations

With `DATABASE_URL` configured in `backend/.env`:
```bash
alembic upgrade head
```

### 3. Run the Idempotent Northstar Seed

Seeds **Northstar Technologies** (`slug: "northstar-technologies"`), its baseline `AuditEvent`, the Stage 2 Hero Demo (**Senior Software Engineer**, **Daniel** & **Maya**), and **180 synthetic workforce employees + 180 hiring-funnel records** (`2026-Q4`) safely without duplicating rows on re-runs:
```bash
python -m app.seed.run
```

### 4. Start the FastAPI Server

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Verify health check:
- `GET http://localhost:8000/api/health`

### 5. Frontend Setup & Run (`frontend/`)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

---

## Verification Commands (Tests, Lint, Typecheck, Build)

### Backend Tests (`backend/`)

The Pytest suite uses isolated in-memory SQLite fixtures, FastAPI `TestClient`, and deterministic fake AI providers (no live network or Groq calls required):
```bash
cd backend
python -m pytest -v
```

To run only the full-workflow end-to-end demo path regression test:
```bash
cd backend
python -m pytest -v tests/test_e2e_demo_path.py
```

### Frontend Checks (`frontend/`)

```bash
cd frontend
npm run lint
npm run typecheck
npm run build
```

---

## Deployment Instructions

### Backend on Render (FastAPI + PostgreSQL/Supabase)

1. Create a new **Web Service** on Render connected to this repository.
2. Set **Root Directory** to `backend`.
3. Set **Build Command**:
   ```bash
   pip install -r requirements.txt
   ```
4. Set **Pre-Deploy Command** (or run once via Render Shell before traffic):
   ```bash
   alembic upgrade head && python -m app.seed.run
   ```
5. Set **Start Command**:
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port $PORT
   ```
6. Configure **Environment Variables** in Render (server-side only):
   - `APP_ENV=production`
   - `DEMO_MODE=true`
   - `CORS_ORIGINS=https://your-vercel-app.vercel.app` (comma-separated if multiple origins)
   - `DATABASE_URL=postgresql+psycopg://postgres:YOUR_DB_PASSWORD@YOUR_HOST:5432/postgres`
   - `AI_PROVIDER=groq`
   - `GROQ_API_KEY=<your_groq_api_key>`
   - `GROQ_MODEL=openai/gpt-oss-120b`
   - `GROQ_BASE_URL=https://api.groq.com/openai/v1`
   - `TRANSCRIPTION_MODE=verified_transcript`
   - `MAX_UPLOAD_MB=15`
   - `MIN_COHORT_SIZE=10`
   - Optional storage: `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET`
7. Verify `GET https://<your-render-service>.onrender.com/api/health` returns `"status": "ok"` and `"ai": { "configured": true }`.

### Frontend on Vercel (Next.js App Router)

1. Import this repository into Vercel.
2. Set **Root Directory** explicitly to `frontend`.
3. Keep the default Next.js framework preset (`npm run build` / `.next`).
4. Configure **Environment Variables** in Vercel:
   - `NEXT_PUBLIC_API_BASE_URL=https://<your-render-service>.onrender.com` (no trailing slash)
   - `NEXT_PUBLIC_DEMO_MODE=true`
5. Redeploy after updating `NEXT_PUBLIC_API_BASE_URL` so the browser client targets your Render backend, and ensure the Vercel domain is listed in Render's `CORS_ORIGINS`.

---

## Demo Screenshots / Video Capture Checklist

Use this walkthrough order against a freshly seeded database (`python -m app.seed.run`) with `GROQ_API_KEY` configured:

1. **Overview (`/`)**
   - Verify the **Synthetic demo data — Northstar Technologies** banner is visible.
   - Confirm `GET /api/health` card shows database connected and Groq configured.
   - Capture the 4-stage workflow overview and entry links.
2. **Stage 1 — Role Integrity (`/role-integrity`)**
   - Load the sample Senior Software Engineer job description (or upload a `.txt` JD) and click **Audit Role**.
   - Show extracted essential vs. preferred requirements, ambiguous wording flags with exact source spans, competency rubric, and **Approve Revised Brief & Rubric**.
3. **Stage 2 — Evaluation Integrity (`/evaluation-integrity`)**
   - Load/view the **Daniel & Maya** Hero Scenario for *Senior Software Engineer*.
   - Show the synthetic audio player (or graceful audio-unavailable state) and verified, editable transcripts.
   - Run **Analyze Transcript** on both Daniel and Maya to extract rubric-mapped evidence spans.
   - Run **Compare Evaluations** to surface the paired-evidence finding: equivalent Q3 outbox trade-off evidence described as *"confident"* for Daniel vs. *"aggressive"* for Maya, framed as a **potential evaluation inconsistency** (not proof of discrimination).
4. **Human Finding Review**
   - On the paired-evidence finding, record a human review action (**Accept**, **Dismiss**, or **Needs More Evidence**) with a reviewer name and rationale.
5. **Stage 3 — Decision Records (`/decision-records`)**
   - Compile a Decision Record for Maya's interview; show missing-evidence / unresolved-finding completeness checks.
   - Complete human **Sign-Off & Approve** (unlocking the candidate-facing explanation), inspect the append-only **Audit Trail**, and open the printable/export view.
6. **Workforce Equity Intelligence (`/workforce-equity`)**
   - Inspect **Pay Gap** (raw vs. like-for-like `(job_family, level)` cells), **Leadership Representation**, **Progression & Retention**, and **Hiring Funnel** views.
   - Point out sample counts (`n`), data coverage, descriptive non-causation disclaimers, and small-cohort suppression (`n < 10`, e.g., `Non-binary / Other` with `n = 6`).
   - Optionally generate the **Narrative Summary** (`/api/workforce/explain`), noting it summarizes deterministic aggregates only.

---

## Architecture & Product Guardrails

- **Cross-layer contract:** See [`docs/api-contracts.md`](docs/api-contracts.md).
- **Synthetic dataset spec:** See [`docs/synthetic-data.md`](docs/synthetic-data.md).
- **AI & Ethics boundaries:** Clara does not select, reject, rank, or recommend candidates, nor infer protected attributes from names, voices, or behavior. All workforce metrics are computed deterministically in Python/SQL, never by an LLM.
