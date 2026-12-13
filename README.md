<div align="center">

# CLARA

### The AI hiring-integrity agent

**Make hiring criteria explicit. Make evaluations evidence-based. Make workforce inequality visible.**

<br/>

![Next.js](https://img.shields.io/badge/Next.js-App_Router-111111?style=flat-square&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-111111?style=flat-square&logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python-111111?style=flat-square&logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-111111?style=flat-square&logo=postgresql&logoColor=white)
![Pydantic](https://img.shields.io/badge/Pydantic-Validated_AI_Output-111111?style=flat-square&logo=pydantic&logoColor=white)
![Tests](https://img.shields.io/badge/Pytest-HTTPX-111111?style=flat-square&logo=pytest&logoColor=white)

<br/>

[What is Clara](#what-is-clara) &nbsp;|&nbsp;
[The Problem](#the-problem) &nbsp;|&nbsp;
[The Solution](#the-solution) &nbsp;|&nbsp;
[Features](#features) &nbsp;|&nbsp;
[Architecture](#architecture) &nbsp;|&nbsp;
[Tech Stack](#technical-stack) &nbsp;|&nbsp;
[Getting Started](#getting-started)

</div>

<br/>

---

## What is Clara

Clara is an enterprise AI agent that finds gender bias where it usually hides: in the job description, in the interview room and in the workforce data.

HR teams upload the records they already have: roles, people and compensation. Clara reads them alongside interview transcripts, resumes and interviewer feedback. It returns findings that point to the exact sentence, requirement or metric behind them, and it routes every finding to a human reviewer.

Clara works across the whole employee lifecycle through three connected stages and one cross-cutting analytics engine.

```mermaid
flowchart LR
    A["Stage 1<br/>Role Integrity<br/><i>before recruitment</i>"] --> B["Stage 2<br/>Evaluation Integrity<br/><i>during recruitment</i>"]
    B --> C["Stage 3<br/>Decision Transparency<br/><i>after evaluation</i>"]
    D[("Workforce Equity<br/>Intelligence")]
    A -.-> D
    B -.-> D
    C -.-> D

    classDef stage fill:#FFFFFF,stroke:#111111,stroke-width:1.5px,color:#111111;
    classDef core fill:#111111,stroke:#C85B32,stroke-width:2px,color:#F5F3ED;
    class A,B,C stage;
    class D core;
```

<br/>

---

## The Problem

Unfair outcomes in hiring and progression are rarely the result of one obvious act. They build up across a process in which nobody can see the whole picture.

| Where it hides | What goes wrong |
|---|---|
| **Job descriptions** | Vague, inflated or restrictive requirements quietly filter people out before an interview happens. |
| **Interviews** | Answers are remembered rather than recorded, so the same behaviour is read differently from one candidate to the next. |
| **Interviewer feedback** | Subjective remarks such as "aggressive", "abrasive" or "not a culture fit" are written down with no supporting evidence. |
| **Selection decisions** | When one candidate advances over another, nobody can show whether the recorded evidence actually supported the choice. |
| **Workforce records** | Pay, promotion and leadership gaps sit in spreadsheets, apart from the decisions that produced them. |

Each of these records lives in a different system. Read separately, every step can look reasonable. The pattern only appears when they are read together, and that is the gap Clara closes.

<br/>

---

## The Solution

Clara connects what is normally disconnected. It builds one evidence trail from the first requirement in a job description to the last row of a pay report.

```mermaid
flowchart TB
    subgraph IN["What HR provides"]
        direction LR
        I1["Roles and<br/>job descriptions"]
        I2["People and<br/>organizational data"]
        I3["Compensation<br/>records"]
        I4["Interview transcripts,<br/>resumes and feedback"]
    end

    subgraph CL["What Clara does"]
        direction LR
        C1["Audits the criteria"]
        C2["Extracts the evidence"]
        C3["Compares the<br/>characterizations"]
        C4["Calculates the<br/>workforce metrics"]
    end

    subgraph OUT["What HR receives"]
        direction LR
        O1["Evidence-linked findings"]
        O2["Traceable decision records"]
        O3["Workforce equity analytics"]
    end

    IN --> CL --> OUT
    OUT --> H["Human review<br/>accept, dismiss or request more evidence"]

    classDef box fill:#FFFFFF,stroke:#111111,color:#111111;
    classDef human fill:#111111,stroke:#C85B32,stroke-width:2px,color:#F5F3ED;
    class I1,I2,I3,I4,C1,C2,C3,C4,O1,O2,O3 box;
    class H human;
```

Two principles run through every feature:

- **Every finding is traceable.** A finding without a source reference (a requirement span, a transcript excerpt, a feedback comment or a metric) is rejected before it reaches a user.
- **People decide.** Clara examines the process and reports what it finds. Reviewers resolve each finding, and a named person signs every decision record.

<br/>

---

## Solution Flow

### End-to-end workflow

```mermaid
flowchart TD
    S([HR uploads roles, people and compensation]) --> R1

    subgraph ST1["Stage 1  |  Role Integrity"]
        R1["Ingest job description"] --> R2["Extract requirements<br/>and ambiguous wording"]
        R2 --> R3["Classify essential<br/>vs preferred"]
        R3 --> R4["Map to observable<br/>competencies"]
        R4 --> R5["Generate revised brief<br/>and interview rubric"]
        R5 --> R6{{"Human approves<br/>criteria"}}
    end

    R6 --> E1

    subgraph ST2["Stage 2  |  Evaluation Integrity"]
        E1["Load interview transcript<br/>and resume"] --> E2["Extract evidence<br/>by competency"]
        E2 --> E3["Compare evaluator<br/>feedback to evidence"]
        E3 --> E4["Detect unsupported or<br/>inconsistent remarks"]
        E4 --> E5{{"Reviewer resolves<br/>each finding"}}
    end

    E5 --> D1

    subgraph ST3["Stage 3  |  Decision Transparency"]
        D1["Compile criteria, evidence,<br/>scores and findings"] --> D2["Check for missing evidence<br/>and open flags"]
        D2 --> D3["Draft evidence-backed rationale"]
        D3 --> D4{{"Human sign-off"}}
        D4 --> D5[("Versioned audit trail")]
    end

    S --> W1

    subgraph WF["Workforce Equity Intelligence"]
        W1["Pay and like-for-like<br/>comparison"] --> W4["Equity dashboard"]
        W2["Representation and<br/>leadership"] --> W4
        W3["Progression and<br/>funnel conversion"] --> W4
    end

    W1 ~~~ W2 ~~~ W3

    classDef step fill:#FFFFFF,stroke:#111111,color:#111111;
    classDef gate fill:#111111,stroke:#C85B32,stroke-width:2px,color:#F5F3ED;
    class R1,R2,R3,R4,R5,E1,E2,E3,E4,D1,D2,D3,W1,W2,W3,W4 step;
    class R6,E5,D4 gate;
```

### Interview intelligence

The interview stage is where subtle bias is most often introduced and least often noticed. Clara reads the transcript, the resume and the interviewer's written remarks together.

```mermaid
sequenceDiagram
    autonumber
    actor HR as HR Reviewer
    participant UI as Clara Workspace
    participant API as Clara API
    participant AI as AI Adapter
    participant DB as Database

    HR->>UI: Open interview, transcript and resume
    UI->>API: Request analysis against approved rubric
    API->>DB: Load rubric, transcript, feedback
    API->>AI: Extract evidence per competency
    AI-->>API: Structured evidence with source spans
    API->>API: Validate schema and source references
    API->>AI: Compare feedback with evidence
    AI-->>API: Flags with paired excerpts
    API->>DB: Persist findings and audit event
    API-->>UI: Evidence view and potential inconsistencies
    HR->>UI: Accept, dismiss or request more evidence
    UI->>API: Record resolution with reason
    API->>DB: Append audit event
```

A typical finding looks like this:

```text
FINDING   Potential evaluation inconsistency                        Status: Open
------------------------------------------------------------------------------
Evidence A   "...set out the trade-off and recommended deferring the migration."
Feedback A   "Confident and decisive."

Evidence B   "...explained the trade-off and recommended pausing the migration."
Feedback B   "Aggressive and overly assertive."

Rationale    Comparable behaviour in the transcripts is characterized in very
             different terms. Clara requests supporting evidence for each label.

Action       Reviewer: Accept  |  Dismiss  |  Request more evidence
```

<br/>

---

## Features

### Stage 1: Role Integrity

*Before recruitment. Start with the right criteria.*

| Capability | What it does |
|---|---|
| Job-description audit | Finds vague, duplicated, inflated or weakly justified requirements and wording that may exclude capable candidates. |
| Requirement classification | Separates essential from preferred requirements so that nothing optional becomes a filter. |
| Competency mapping | Maps each requirement to a competency that can be observed in an interview. |
| Evidence spans | Keeps the original wording and highlights the exact text behind every finding. |
| Revised brief and rubric | Suggests clearer wording and a structured interview rubric for human approval. |

### Stage 2: Evaluation Integrity

*During recruitment. Evaluate the evidence. Question the inconsistency.*

| Capability | What it does |
|---|---|
| Transcript and resume analysis | Extracts evidence from answers and maps it to the approved competencies. |
| Interviewer remark detection | Surfaces subjective, unsupported or gender-coded remarks in evaluator feedback. |
| Subtle bias detection | Compares how comparable evidence is characterized across candidates, beyond explicit discriminatory language. |
| Outcome-to-evidence check | Examines whether the choice to advance one candidate over another is supported by the recorded evidence. |
| Paired excerpts | Every flag shows the two passages that triggered it, side by side. |
| Human review | Reviewers accept, dismiss or request more evidence, with a reason and a timestamp. |

### Stage 3: Decision Transparency

*After evaluation. Every decision deserves an explanation.*

| Capability | What it does |
|---|---|
| Decision record | Compiles criteria version, rubric, evidence, human-entered scores, comments and findings in one record. |
| Completeness gate | Highlights missing evidence and unresolved findings before a record can be finalized. |
| Grounded rationale | Drafts a rationale strictly from stored evidence. |
| Human sign-off | A named reviewer approves the record before any candidate-facing explanation is shared. |
| Audit trail | Append-only history of every reviewer action. |
| Print and export view | A clean record ready for archive or review. |

### Workforce Equity Intelligence

*Look beyond the hiring decision.*

HR uploads three documents: **roles**, **people** and **compensation**. Clara turns them into an equity workspace.

```mermaid
flowchart LR
    U1["Roles"] --> M["Validated and<br/>joined dataset"]
    U2["People"] --> M
    U3["Compensation"] --> M
    M --> P["Pay-gap analysis<br/>raw and like-for-like"]
    M --> Rp["Representation<br/>by department and level"]
    M --> L["Leadership<br/>representation"]
    M --> Pr["Promotion and<br/>progression patterns"]
    M --> F["Recruitment funnel<br/>conversion"]
    P --> X["Anomalies surfaced<br/>for investigation"]
    Rp --> X
    L --> X
    Pr --> X
    F --> X

    classDef n fill:#FFFFFF,stroke:#111111,color:#111111;
    classDef hot fill:#111111,stroke:#C85B32,stroke-width:2px,color:#F5F3ED;
    class U1,U2,U3,M,P,Rp,L,Pr,F n;
    class X hot;
```

| Analysis | Output |
|---|---|
| Gender pay gap | Raw mean and median differences in compensation. |
| Like-for-like comparison | Differences within the same job family and level, shown where sample sizes allow. |
| Representation | Gender representation across departments and organizational levels. |
| Leadership | Women's representation at leadership levels. |
| Progression | Promotion rates and retention by cohort. |
| Funnel | Application, screen, interview, offer and hire conversion differences. |

Every number is calculated deterministically in Python and SQL. Each view shows sample sizes and data coverage, and groups below the configurable minimum cohort size (default 10) are suppressed.

<br/>

---

## Unique Selling Proposition

> Most diversity tools report inequality after the fact. Clara moves from reporting to intervention.

| Differentiator | Why it matters |
|---|---|
| **Full lifecycle coverage** | One workflow connects role design, interview evidence, decision records and workforce outcomes, where other products offer separate dashboards. |
| **Evidence-grounded findings** | Every flag links to the exact requirement, transcript passage, feedback comment or metric that raised it. |
| **Subtle bias, not only explicit bias** | Clara compares how the same behaviour is described for different candidates, which keyword filters cannot do. |
| **AI interprets, code calculates** | Language models read text and extract evidence. Every count, rate and gap comes from deterministic Python and SQL. |
| **Active review workflow** | Findings are accepted, dismissed or escalated, and each action is recorded in the audit trail. |
| **Human accountability** | Clara prepares the evidence. People make and sign every decision. |

<br/>

---

## System Design

### System context

```mermaid
flowchart LR
    subgraph Users
        U1["HR and Talent Acquisition"]
        U2["Hiring managers"]
        U3["People analytics and equity teams"]
        U4["Compliance and executives"]
    end

    subgraph Clara["Clara Platform"]
        direction TB
        FE["Web workspace<br/>Next.js"]
        BE["Clara API<br/>FastAPI"]
        FE <--> BE
    end

    subgraph Ext["External services"]
        LLM["LLM provider"]
        DBS[("PostgreSQL<br/>Supabase")]
        ST[("Private storage")]
    end

    Users --> FE
    BE --> LLM
    BE --> DBS
    BE --> ST

    classDef a fill:#FFFFFF,stroke:#111111,color:#111111;
    classDef b fill:#111111,stroke:#C85B32,stroke-width:2px,color:#F5F3ED;
    class U1,U2,U3,U4,LLM,DBS,ST a;
    class FE,BE b;
```

### Finding lifecycle

```mermaid
stateDiagram-v2
    [*] --> Open: Clara raises a finding with source references
    Open --> Accepted: Reviewer accepts
    Open --> Dismissed: Reviewer dismisses with reason
    Open --> NeedsEvidence: Reviewer requests more evidence
    NeedsEvidence --> Open: Evidence added
    Accepted --> Recorded
    Dismissed --> Recorded
    Recorded --> [*]: Written to the decision record and audit trail
```

### Decision record gate

```mermaid
flowchart LR
    A["Compile record"] --> B{"Missing evidence?"}
    B -- Yes --> A2["Flag and return"]
    B -- No --> C{"Unresolved findings?"}
    C -- Yes --> C2["Block sign-off"]
    C -- No --> D{{"Human sign-off"}}
    D --> E["Candidate-facing explanation unlocked"]
    D --> F[("Audit event appended")]

    classDef n fill:#FFFFFF,stroke:#111111,color:#111111;
    classDef g fill:#111111,stroke:#C85B32,stroke-width:2px,color:#F5F3ED;
    class A,A2,C2,E,F n;
    class D g;
```

### Data model

```mermaid
erDiagram
    ORGANIZATION ||--o{ ROLE : owns
    ROLE ||--o{ CANDIDATE : "applied for"
    CANDIDATE ||--o{ INTERVIEW : has
    INTERVIEW ||--o{ EVALUATION : "reviewed in"
    ROLE ||--o{ FINDING : "raises"
    INTERVIEW ||--o{ FINDING : "raises"
    EVALUATION ||--o{ FINDING : "raises"
    FINDING ||--o{ AUDIT_EVENT : "logged as"
    CANDIDATE ||--o{ DECISION_RECORD : "summarized in"
    ROLE ||--o{ DECISION_RECORD : "criteria for"
    ORGANIZATION ||--o{ WORKFORCE_SNAPSHOT : holds
    CANDIDATE ||--o| CANDIDATE_DEMOGRAPHICS : "restricted link"

    ROLE {
        uuid id
        string title
        string level
        text description
        json rubric
        int version
    }
    FINDING {
        uuid id
        string category
        string severity
        json source_refs
        text rationale
        string status
    }
    DECISION_RECORD {
        uuid id
        int criteria_version
        text summary
        string reviewer
        string status
    }
    AUDIT_EVENT {
        uuid id
        string actor
        string action
        timestamp at
    }
    CANDIDATE_DEMOGRAPHICS {
        uuid candidate_id
        string group
        string access_scope
    }
```

<br/>

---

## Architecture

Clara is a modular, layered system. The AI layer is isolated behind an adapter, and analytics never touch a language model.

```mermaid
flowchart TB
    subgraph L1["Experience layer"]
        direction LR
        P1["Overview"] ~~~ P2["Role Integrity"] ~~~ P3["Evaluation Integrity"] ~~~ P4["Decision Records"] ~~~ P5["Workforce Equity"]
    end

    subgraph L2["API layer  |  FastAPI"]
        direction LR
        A1["Routers"] ~~~ A2["Request validation"] ~~~ A3["Error envelope"] ~~~ A4["CORS and config"]
    end

    subgraph L3["Domain services"]
        direction LR
        S1["Role audit"] ~~~ S2["Interview analysis"] ~~~ S3["Feedback consistency"] ~~~ S4["Decision records"] ~~~ S5["Workforce analytics"]
    end

    subgraph L4["AI adapter"]
        direction LR
        D1["Provider client"] ~~~ D2["Prompt templates"] ~~~ D3["Pydantic schema validation"] ~~~ D4["Source-reference check"]
    end

    subgraph L5["Data layer"]
        direction LR
        B1[("PostgreSQL")] ~~~ B2["SQLAlchemy ORM"] ~~~ B3["Alembic migrations"] ~~~ B4[("Private storage")]
    end

    L1 -->|"typed API client"| L2
    L2 --> L3
    S1 --> L4
    S2 --> L4
    S3 --> L4
    S4 --> L4
    L3 --> L5
    S5 -->|"deterministic Python and SQL"| L5

    classDef layer fill:#FFFFFF,stroke:#111111,color:#111111;
    class P1,P2,P3,P4,P5,A1,A2,A3,A4,S1,S2,S3,S4,S5,D1,D2,D3,D4,B1,B2,B3,B4 layer;
```

### Request lifecycle

```mermaid
flowchart LR
    R1["Browser"] --> R2["FastAPI endpoint"]
    R2 --> R3["Validate request"]
    R3 --> R4["Load role, rubric<br/>and evidence"]
    R4 --> R5["AI adapter<br/>where language is involved"]
    R5 --> R6["Validate structured<br/>output"]
    R6 --> R7["Deterministic rules<br/>and calculations"]
    R7 --> R8["Persist results and<br/>source references"]
    R8 --> R9["Return finding IDs<br/>and UI-ready data"]
    R9 --> R10{{"Reviewer acts"}}
    R10 --> R11[("Append audit event")]

    classDef n fill:#FFFFFF,stroke:#111111,color:#111111;
    classDef g fill:#111111,stroke:#C85B32,stroke-width:2px,color:#F5F3ED;
    class R1,R2,R3,R4,R5,R6,R7,R8,R9,R11 n;
    class R10 g;
```

### Design principles

| Principle | Implementation |
|---|---|
| **Separation of concerns** | Frontend, API, domain services, AI adapter, models and analytics live in separate modules. |
| **Single AI gateway** | All model calls pass through `backend/app/services/`. Route handlers never call a provider directly. |
| **Validated AI output** | Structured JSON is validated with Pydantic. Malformed or source-less results are rejected. |
| **Deterministic numbers** | Counts, rates and gaps are computed in Python and SQL, never by a model. |
| **Bounded orchestration** | A modular orchestrator calls specialist services with fixed inputs and outputs, so every step is testable. |
| **Demographic separation** | Voluntary demographic data lives in a restricted table, is kept out of individual assessment prompts and is used only for authorized aggregate analysis. |
| **Server-side secrets** | Database credentials and AI keys never reach the browser. |
| **Typed contracts** | Pydantic schemas on the backend are mirrored by TypeScript types on the frontend. |

<br/>

---

## Technical Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js (App Router), React, TypeScript |
| **UI** | Tailwind CSS, Lucide icons |
| **Visualization** | Recharts |
| **Marketing site** | Framer Motion, Three.js, React Three Fiber |
| **Backend** | Python, FastAPI, Pydantic |
| **Persistence** | PostgreSQL (Supabase), SQLAlchemy, Alembic migrations |
| **AI** | Groq-hosted language model through a provider adapter, structured JSON output |
| **Analytics** | Python and SQL, deterministic calculations |
| **Storage** | Supabase private bucket |
| **Testing** | Pytest, HTTPX, TypeScript typecheck, ESLint |
| **Deployment** | Vercel (frontend), Render (API), Supabase (database and storage) |

### Repository structure

```text
Clara/
├── backend/                  FastAPI, Pydantic, SQLAlchemy, Alembic, AI adapter, Pytest
│   ├── app/
│   │   ├── api/              Routers: health, roles, interviews, evaluations,
│   │   │                     findings, decision-records, workforce
│   │   ├── core/             Settings, error envelope, CORS
│   │   ├── db/               Engine, base, session dependency
│   │   ├── models/           Organization, Role, Candidate, Interview, Evaluation,
│   │   │                     Finding, DecisionRecord, Workforce*, AuditEvent
│   │   ├── schemas/          Pydantic request and response contracts
│   │   ├── seed/             Idempotent workspace seed CLI
│   │   └── services/         Domain services, analytics and AI adapter
│   ├── alembic/              Database migrations
│   └── tests/                Unit, contract and end-to-end tests
├── frontend/                 Next.js App Router, React, TypeScript, Tailwind CSS
│   └── src/
│       ├── app/              Workspace routes and marketing home page
│       ├── components/       Layout shell, stage UI and marketing components
│       ├── lib/api/          Typed FastAPI client
│       └── types/            TypeScript contracts mirroring backend schemas
├── docs/
│   └── api-contracts.md      Cross-layer API, error envelope and environment contract
└── README.md
```

### Workspace routes

| Route | Module |
|---|---|
| `/` | Product home page |
| `/overview` | Workspace overview and workflow status |
| `/role-integrity` | Stage 1: job-description audit, rubric and approval |
| `/evaluation-integrity` | Stage 2: transcript evidence and feedback review |
| `/decision-records` | Stage 3: decision records, sign-off and audit trail |
| `/workforce-equity` | Pay, representation, progression and funnel analytics |

<details>
<summary><strong>API reference</strong></summary>

<br/>

| Method and route | Purpose |
|---|---|
| `GET /api/health` | Service, database and AI configuration status |
| `POST /api/roles/audit` | Audit a job description and return structured findings with a revised brief |
| `GET /api/roles/{role_id}` | Fetch a role, its rubric and its audit history |
| `POST /api/interviews` | Create an interview record |
| `POST /api/interviews/{id}/transcribe` | Load the verified transcript |
| `POST /api/interviews/{id}/analyze` | Extract competency evidence against the approved rubric |
| `POST /api/evaluations/compare` | Compare evaluator feedback with evidence and flag inconsistencies |
| `GET /api/findings` | List findings with filters and review status |
| `PATCH /api/findings/{id}` | Record a reviewer resolution and reason |
| `POST /api/decision-records` | Generate a draft decision record |
| `GET /api/decision-records/{id}` | Fetch a decision record and its audit trail |
| `POST /api/workforce/pay-gap` | Raw and like-for-like compensation measures |
| `POST /api/workforce/representation` | Representation, leadership and progression measures |

Full request and response schemas are in [`docs/api-contracts.md`](docs/api-contracts.md).

</details>

<br/>

---

## Getting Started

### Prerequisites

- Python 3.10 or later
- Node.js 20 or later and npm
- A PostgreSQL database (Supabase recommended)
- A Groq API key for the AI-backed analyses. Health checks and workforce analytics run without one.

### Configuration

Copy the example environment files and fill in your values. Never commit `.env` files.

| File | Variables |
|---|---|
| `backend/.env` | `DATABASE_URL`, `AI_PROVIDER`, `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_BASE_URL`, `CORS_ORIGINS`, `MIN_COHORT_SIZE`, `MAX_UPLOAD_MB` |
| `frontend/.env.local` | `NEXT_PUBLIC_API_BASE_URL` |

### Run locally

```bash
# 1. Backend
cd backend
python -m venv .venv
source .venv/bin/activate            # Windows: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
python -m app.seed.run
uvicorn app.main:app --reload --port 8000

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`. The API health check is at `http://localhost:8000/api/health`.

### Quality checks

```bash
cd backend  && python -m pytest -v
cd frontend && npm run lint && npm run typecheck && npm run build
```

### Deployment

| Service | Platform | Root directory |
|---|---|---|
| Frontend | Vercel | `frontend` |
| API | Render | `backend` |
| Database and storage | Supabase | not applicable |

Set `NEXT_PUBLIC_API_BASE_URL` on Vercel to the Render service URL, and add the Vercel domain to `CORS_ORIGINS` on Render.

<br/>

---

<div align="center">

**CLARA**

Clarity in the criteria. Evidence in the evaluation. Accountability in the decision.

</div>