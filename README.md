# NexaTech Knowledge Hub — Enterprise RBAC RAG Search Engine

An enterprise document search and Q&A platform for **NexaTech Solutions** demonstrating **Role-Based Access Control (RBAC)** enforced directly at the **Vector Database level** via strict Qdrant metadata pre-filtering before similarity search runs.

---

## Architecture Overview

```
User (JWT: role) ─▶ FastAPI Auth (PyJWT) ─▶ Role Hierarchy Expansion
                                               │
   ┌───────────────────────────────────────────┘
   ▼
Qdrant Vector Search (Filter: access_level ∈ allowed_roles)  ◀── Pre-filter BEFORE scoring
   │
   ├─ No hits OR max_score < 0.35 ──▶ Guardrail: Immediate Access-Denied (LLM never called)
   │
   └─ Authorized hits >= 0.35 ─────▶ Grounded LLM Generation + Page-Level Citations
```

### Role Hierarchy
| Role | Permitted `access_level` Tiers |
|------|--------------------------------|
| `employee` | `["employee"]` |
| `hr` | `["employee", "hr"]` |
| `admin` | `["employee", "hr", "admin"]` |

### Tech Stack
- **Backend:** Python 3.10+, FastAPI, Uvicorn, Pydantic v2, PyJWT, Qdrant (local persistent mode `./qdrant_data`), PyMuPDF (`fitz`), LangChain `RecursiveCharacterTextSplitter`
- **LLM & Embeddings:** Configurable via `.env` for **Google Gemini** (`text-embedding-004` + `gemini-2.5-flash`) or **OpenAI** (`text-embedding-3-small` + `gpt-4o-mini`)
- **Frontend:** React (Vite), Tailwind CSS, Axios, Lucide React

---

## Setup & Running Locally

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

Edit `backend/.env` and add your API key (`GEMINI_API_KEY` if `LLM_PROVIDER=gemini`, or `OPENAI_API_KEY` if `LLM_PROVIDER=openai`).

### 2. Seed Dummy PDFs into Qdrant
```bash
cd backend
python seed_data.py
```
This generates 3 realistic PDFs in `backend/dummy_docs/` (`employee_handbook.pdf`, `hr_compensation_policy.pdf`, `board_financial_report_2026.pdf`) and indexes them into `backend/qdrant_data/`.

### 3. Start the FastAPI Server
```bash
cd backend
uvicorn app.main:app --reload --port 8000
```

### 4. Frontend Setup & Dev Server
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## API Endpoints

| Method | Endpoint | Auth / Role | Description |
|--------|----------|-------------|-------------|
| `POST` | `/api/auth/login` | Public | Issues HS256 JWT for `employee`, `hr`, or `admin` |
| `GET` | `/api/documents` | Any JWT | Lists unique documents permitted for the caller's role |
| `POST` | `/api/documents/upload` | `hr`, `admin` | Parses PDF page-by-page, chunks, embeds, and upserts into Qdrant (`403` for `employee`) |
| `POST` | `/api/chat/query` | Any JWT | Runs Qdrant `MatchAny` pre-filtered search + threshold guardrail + grounded LLM answer |
| `GET` | `/api/health` | Public | Health check |
