# Clara — AI Hiring-Integrity Agent

> **Synthetic Demo Notice:** Clara's demonstration workspace models a fictional enterprise (**Northstar Technologies**) using 100% synthetic candidates, interview transcripts, audio assets, interviewer comments, employee compensation records, and hiring-funnel counts. Synthetic demo metrics must never be represented as real-world findings or legal determinations.

Clara is a review and assurance layer around human hiring and workforce decisions. It connects four stages into one evidence-grounded workflow:

1. **Role Integrity** (pre-recruitment job description & rubric audit)
2. **Evaluation Integrity** (transcript-first evidence extraction & evaluator feedback consistency review)
3. **Decision Transparency** (evidence-grounded rationale drafts, human review sign-off, and append-only audit trail)
4. **Workforce Equity Intelligence** (deterministic Python/SQL compensation, representation, progression, and funnel analytics)

---

## Repository Structure

```text
Clara/
├── backend/                  # FastAPI, Pydantic, SQLAlchemy, Alembic, Groq adapter, Pytest
│   ├── app/
│   │   ├── api/              # FastAPI routers (/api/health, upcoming stage endpoints)
│   │   ├── core/             # Settings, error envelope, logging/CORS config
│   │   ├── db/               # SQLAlchemy engine, Base, session dependency
│   │   ├── models/           # ORM models (Organization, AuditEvent, etc.)
│   │   ├── schemas/          # Pydantic request/response contracts
│   │   ├── seed/             # Idempotent Northstar Technologies seed entry point
│   │   └── services/         # Modular domain services & Groq AI adapter
│   ├── alembic/              # Database migrations
│   ├── tests/                # Pytest + HTTPX test suite
│   ├── .env.example          # Backend environment template (Groq + PostgreSQL/Supabase)
│   └── requirements.txt
├── frontend/                 # Next.js App Router, React, TypeScript, Tailwind CSS
│   ├── src/
│   │   ├── app/              # Enterprise workspace routes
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
- **PostgreSQL** (Supabase PostgreSQL connection string for local/deployed persistence)
- **Groq API Key** (required later for AI-backed Role/Evaluation/Decision stages; `GET /api/health` works without a key and reports `ai.configured: false`)

---

## Environment Configuration

Copy the `.env.example` templates and supply local values. **Never commit `.env` or `.env.local` files.**

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env`:

- `APP_ENV=development`
- `DEMO_MODE=true`
- `CORS_ORIGINS=http://localhost:3000`
- `DATABASE_URL=postgresql+psycopg://postgres:YOUR_DB_PASSWORD@YOUR_HOST:5432/postgres`
- `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET` (server-side only; optional in local foundation)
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

## Backend Setup, Migrations, Seed & Run

From the `backend/` directory:

### 1. Create / activate virtual environment and install dependencies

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

### 2. Run database migrations

With `DATABASE_URL` configured in `backend/.env`:
```bash
alembic upgrade head
```

### 3. Run the idempotent foundation seed

Seeds **Northstar Technologies** (`slug: "northstar-technologies"`) and its baseline `AuditEvent` safely (repeatable without duplicates):
```bash
python -m app.seed.run
```

### 4. Start the FastAPI server

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Verify health check:
- `GET http://localhost:8000/api/health`

### 5. Run backend tests

The test suite uses isolated test fixtures (in-memory SQLite + FastAPI `TestClient`) and runs without external database or network calls:
```bash
python -m pytest
```

---

## Frontend Setup, Run & Verification

From the `frontend/` directory:

### 1. Install dependencies

```bash
cd frontend
npm install
```

### 2. Start the Next.js dev server

```bash
npm run dev
```

Open `http://localhost:3000`.

### 3. Run frontend checks

```bash
npm run lint
npm run typecheck
npm run build
```

---

## Architecture & Product Guardrails

- **Cross-layer contract:** See [`docs/api-contracts.md`](docs/api-contracts.md).
- **Synthetic dataset spec:** See [`docs/synthetic-data.md`](docs/synthetic-data.md).
- **AI & Ethics boundaries:** Clara does not select, reject, rank, or recommend candidates, nor infer protected attributes from names, voices, or behavior. All workforce metrics are computed deterministically in Python/SQL, never by an LLM.
