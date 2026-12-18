# NexaTech Knowledge Hub — Enterprise RBAC RAG Search Engine

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![Qdrant](https://img.shields.io/badge/Qdrant-Vector%20DB-DC244C)
![React](https://img.shields.io/badge/React-18%20%2B%20Vite-61DAFB?logo=react&logoColor=black)
![TailwindCSS](https://img.shields.io/badge/Tailwind%20CSS-3.4-06B6D4?logo=tailwindcss&logoColor=white)

An enterprise document intelligence and Q&A platform for **NexaTech Solutions** that enforces **Zero-Trust Role-Based Access Control (RBAC)** directly inside the **vector database retrieval layer**—before similarity scoring or LLM generation ever run.

---

## Why Vector-Level Pre-Filtering?

Naive RAG implementations often retrieve top-$k$ chunks globally and filter permissions afterward in application code. That approach leaks unauthorized context into ranking slots, degrades recall for lower-privilege users, and risks prompt-injection leakage.

**NexaTech Knowledge Hub** solves this at the storage layer:
1. Every ingested PDF chunk is tagged with an `access_level` payload (`employee`, `hr`, `admin`) in Qdrant.
2. Every query expands the caller's JWT role into permitted tiers and passes a Qdrant `MatchAny` metadata pre-filter **before** ANN vector scoring.
3. Queries with zero authorized hits or top cosine similarity below `0.60` are blocked immediately—**the LLM is never invoked**.

---

## RAG Pipeline & Security Architecture

```mermaid
flowchart LR
    subgraph Ingestion["PDF Ingestion & Lifecycle"]
        A["PDF Upload (HR / Admin)"] --> B["PyMuPDF Page Extraction"]
        B --> C["RecursiveCharacterTextSplitter<br/>(600 chars / 100 overlap)"]
        C --> D["Embeddings<br/>(Gemini / OpenAI)"]
        D --> E[("Qdrant Vector DB<br/>payload: access_level, page, filename")]
        F["Permanent Delete (RBAC)"] -->|FilterSelector Purge| E
    end

    subgraph Retrieval["Zero-Trust Query Pipeline"]
        U["User Query + HS256 JWT"] --> G["Role Expansion<br/>employee / hr / admin"]
        G --> H["Qdrant query_points<br/>MatchAny Pre-Filter"]
        E --> H
        H --> I{"Top Score >= 0.60?"}
        I -- No --> J["Immediate Guardrail<br/>403-style Access Denied<br/>(0 LLM Calls)"]
        I -- Yes --> K["Hybrid Re-Ranking<br/>0.75 * Cosine + 0.25 * Keyword"]
        K --> L["Grounded JSON Generation<br/>(has_answer, used_chunk_ids)"]
        L --> M["Verified Answer + Page Citations"]
    end
```

### Core Pipeline Engineering
- **Metadata Pre-Filtering:** Uses `qdrant_client.models.Filter` with `MatchAny` on `access_level` so unauthorized vectors are invisible to the search index.
- **Similarity Guardrail (`0.60`):** Short-circuits out-of-scope or restricted queries before LLM token spend.
- **Hybrid Re-Ranking:** Fetches `max(top_k * 3, 12)` candidates and re-ranks using `0.75 * vector_score + 0.25 * keyword_overlap` (with stopword filtering) to boost exact domain term precision.
- **Grounded Structured Output:** Enforces `GroundedLLMOutput` (`has_answer`, `answer`, `used_chunk_ids`) via `temperature=0.0` JSON schema output so only chunks actually cited by the model appear as page-level citations.
- **Full Document Lifecycle:** Supports role-gated PDF ingestion (`POST /api/documents/upload`) and permanent vector purging (`DELETE /api/documents`) via Qdrant `FilterSelector`.

---

## RBAC Clearance Matrix

| Role | Demo Persona | Permitted `access_level` Tiers | Seeded Documents Accessible |
|------|--------------|--------------------------------|-----------------------------|
| `employee` | Alex Rivera | `["employee"]` | `employee_handbook.pdf` |
| `hr` | Priya Sharma | `["employee", "hr"]` | `employee_handbook.pdf`, `hr_compensation_policy.pdf` |
| `admin` | Jordan Vance | `["employee", "hr", "admin"]` | All above + `board_financial_report_2026.pdf` |

---

## Screenshots

### 1. Zero-Trust Login Portal & RBAC Clearance Matrix
![Login Portal and RBAC Clearance Matrix](docs/screenshots/01-login-portal.png)

### 2. Authorized RAG Retrieval & Relevance-Scored Citations (Admin Tier)
![Authorized RAG Retrieval with Citations](docs/screenshots/02-rag-citations.png)

### 3. RBAC Access Guardrail Triggered (Employee Tier Blocked from Financials)
![RBAC Access Guardrail Triggered](docs/screenshots/03-rbac-guardrail.png)

---

## Tech Stack

- **Backend:** Python 3.10+, FastAPI (`0.115.6`), Uvicorn, Pydantic v2, PyJWT (`HS256`), Qdrant (`qdrant-client` local persistent mode `./qdrant_data`), PyMuPDF (`fitz`), LangChain `RecursiveCharacterTextSplitter`
- **LLM & Embeddings (Configurable via `.env`):**
  - **Google Gemini (default):** `gemini-embedding-001` + `gemini-3.5-flash-lite`
  - **OpenAI:** `text-embedding-3-small` + `gpt-4o-mini`
- **Frontend:** React 18 (Vite), Tailwind CSS, Axios, `react-markdown`, Lucide React

---

## Project Structure

```text
enterprise-rbac-rag/
├── docs/
│   └── screenshots/             # Live UI & RBAC guardrail screenshots
├── backend/
│   ├── app/
│   │   ├── routes/
│   │   │   ├── auth.py          # HS256 JWT issuance for demo personas
│   │   │   ├── chat.py          # RBAC-filtered RAG query endpoint
│   │   │   └── documents.py     # List, upload/index, and permanent delete
│   │   ├── auth.py              # Role hierarchy & FastAPI dependencies
│   │   ├── config.py            # Pydantic settings (models, chunking, thresholds)
│   │   ├── main.py              # FastAPI app + CORS configuration
│   │   ├── rag_pipeline.py      # Ingestion, Qdrant pre-filter, hybrid re-rank, LLM
│   │   └── schemas.py           # Request/response Pydantic contracts
│   ├── tests/
│   │   └── test_rbac.py         # Offline Qdrant RBAC & lifecycle test suite (7 tests)
│   ├── seed_data.py             # Generates & indexes 3 tiered PDFs
│   └── requirements.txt
└── frontend/
    └── src/
        ├── components/
        │   ├── Login.jsx        # Split-screen portal + RBAC Clearance Matrix
        │   ├── Sidebar.jsx      # Identity card, 1-click role switcher, doc CRUD
        │   ├── ChatWindow.jsx   # Telemetry header, benchmark prompts, grounded chat
        │   ├── CitationCard.jsx # Expandable citations with relevance score bar
        │   └── UploadModal.jsx  # Drag-and-drop PDF ingestion with tier selector
        ├── context/AuthContext.jsx
        └── services/api.js
```

---

## Quick Start (Local Setup)

### 1. Backend Setup
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
copy .env.example .env
```
Edit `backend/.env` and set `GEMINI_API_KEY` (when `LLM_PROVIDER=gemini`) or `OPENAI_API_KEY` (when `LLM_PROVIDER=openai`).

### 2. Seed Tiered PDFs into Qdrant
```bash
cd backend
python seed_data.py
```
Generates 3 sample PDFs in `backend/dummy_docs/` (`employee_handbook.pdf`, `hr_compensation_policy.pdf`, `board_financial_report_2026.pdf`) and indexes them into `backend/qdrant_data/`.

### 3. Start FastAPI Server
```bash
cd backend
uvicorn app.main:app --reload --port 8000
```

### 4. Start Frontend Dev Server
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## API Reference

| Method | Endpoint | Auth / Role | Description |
|--------|----------|-------------|-------------|
| `POST` | `/api/auth/login` | Public | Issues HS256 JWT for `employee`, `hr`, or `admin` |
| `GET` | `/api/documents` | Any JWT | Lists unique documents permitted for the caller's role |
| `POST` | `/api/documents/upload` | `hr`, `admin` | Extracts PDF pages, chunks, embeds, and upserts into Qdrant (`403` for `employee`) |
| `DELETE` | `/api/documents` | `hr`, `admin` | Permanently purges document vectors from Qdrant (`filename`, `access_level` query params; `403` if outside role tier) |
| `POST` | `/api/chat/query` | Any JWT | Runs Qdrant `MatchAny` pre-filtered search + `0.60` guardrail + hybrid re-ranking + grounded LLM answer |
| `GET` | `/api/health` | Public | Service health check |

---

## Verification & Testing

Run the offline RBAC & RAG pipeline test suite (uses an isolated temporary Qdrant instance and deterministic embeddings—no external API keys required):
```bash
cd backend
python -m unittest tests/test_rbac.py -v
```

Verify the frontend production bundle:
```bash
cd frontend
npm run build
```
