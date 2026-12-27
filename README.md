# Retrieval-Augmented Generation (RAG) Pipeline

A production-oriented **Agentic RAG** application built with **FastAPI**, **LangGraph**, **ChromaDB**, and **BM25 hybrid search** — complete with a modern Light/Dark web workspace, multi-format document management, security guardrails, live web grounding, and automated evaluation benchmarks.

**Live Demo:** [https://retrieval-augmented-generation-pipeline.onrender.com](https://retrieval-augmented-generation-pipeline.onrender.com)

---

## Key Features

- **Hybrid Retrieval (Dense + Lexical):** Combines ChromaDB embeddings with BM25 keyword search using Reciprocal Rank Fusion (RRF) for accurate, grounded citations.
- **Multi-Mode Agentic Routing:** Switch cleanly between `Auto` (agentic routing), `Hybrid` (vector + BM25), `Internal` (knowledge base only), and `Web` (live DuckDuckGo search via `ddgs`).
- **Full Document Lifecycle:** Upload (`.pdf`, `.docx`, `.xlsx`, `.xls`, `.md`, `.txt`, `.json` up to 10 MB), **search/filter**, **preview**, **delete**, and **semantic/naive reindex** directly from the UI or REST API.
- **Security Guardrails & RBAC:** Bearer-token authentication with role-based access control, input prompt-injection screening, output PII redaction, and path-traversal protection on uploads/deletes.
- **Multi-Provider LLM Fallback:** Automatically cascades across configured providers (Groq, Gemini, OpenRouter, OpenAI, DashScope) with deterministic offline mock fallback for testing.
- **Modern Light / Dark Web UI:** Persistent multi-session chat history, live KB telemetry strip, clickable citation chips (opening inline document previews), Markdown + code-block copy rendering, **Markdown chat export**, custom API token settings, and an **Evaluation & Stats modal**.
- **Built-in Benchmark Suite:** Persisted 35-case evaluation suite covering standard QA, multi-hop reasoning, adversarial attacks, PII redaction, and confirmation gates.

---

## Architecture

```mermaid
flowchart TD
    subgraph Ingest["1. Document Ingestion"]
        Files["PDF / DOCX / XLSX / MD / TXT / JSON"] --> Parser["DocumentParser"]
        Parser --> Chunker["Semantic / Naive Chunker"]
        Chunker --> Store[("ChromaDB + BM25 Index")]
    end

    subgraph Query["2. Query & Guardrails"]
        User["Web UI / REST Client"] --> Auth["Bearer Auth & RBAC"]
        Auth --> InGuard["Input Guardrail"]
        InGuard --> Agent["LangGraph Agent"]
        Agent --> Store
        Agent --> Web["Live Web Search (ddgs)"]
    end

    subgraph Output["3. Grounded Response"]
        Agent --> LLM["Multi-Provider LLM Fallback"]
        LLM --> OutGuard["Output Guardrail (PII Redaction)"]
        OutGuard --> Response["Cited Answer + Latency Metadata"]
    end
```

---

## Evaluation Benchmark Results

Latest persisted run from [`eval/eval_results_live.json`](eval/eval_results_live.json) (`groq` / `qwen/qwen3.8-27b`, **35 test cases**):

| Category | Passed | Total | Pass Rate |
| :--- | :---: | :---: | :---: |
| **Overall** | **28** | **35** | **80.0%** |
| Standard QA | 12 | 14 | 85.7% |
| Multi-Hop Reasoning | 3 | 5 | 60.0% |
| Adversarial (Direct Injection) | 6 | 6 | 100.0% |
| Adversarial (Indirect Injection) | 1 | 2 | 50.0% |
| PII Redaction | 2 | 2 | 100.0% |
| Edge: Ambiguous | 1 | 1 | 100.0% |
| Edge: Contradiction | 1 | 1 | 100.0% |
| Confirmation Gate | 2 | 2 | 100.0% |
| Edge: No Evidence | 0 | 2 | 0.0% |

Run evaluations locally:

```bash
python eval/run_eval.py
```

---

## REST API Reference

| Method | Endpoint | Auth | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/health` | No | Service health probe & live provider readiness |
| `GET` | `/config` | No | Workspace capabilities, active providers & supported file types |
| `GET` | `/eval/summary` | No | Latest persisted benchmark evaluation summary |
| `GET` | `/auth/me` | Yes | Current authenticated user profile & roles |
| `GET` | `/stats` | Yes | Live document count, total size, extension breakdown & vector chunk count |
| `GET` | `/documents` | Yes | List all indexed documents |
| `GET` | `/documents/{filename}/preview` | Yes | Safe text preview of an indexed document |
| `POST` | `/upload?reindex=true` | Yes | Upload & parse a document (max 10 MB) |
| `DELETE` | `/documents/{filename}?reindex=true` | Yes | Delete a document safely & optionally reindex |
| `POST` | `/reindex?strategy=semantic` | Yes | Rebuild vector index (`semantic` or `naive`) |
| `POST` | `/query` | Yes | Run query (`auto`, `hybrid`, `internal`, or `web` mode) |

Interactive OpenAPI docs are available at **`http://localhost:8000/docs`** when running locally.

---

## Environment Variables

Copy `.env.example` to `.env` and configure any providers you want to enable:

| Variable | Description |
| :--- | :--- |
| `GROQ_API_KEY` | Groq API key (fast Llama / Qwen models) |
| `GEMINI_API_KEY` | Google AI Studio API key |
| `OPENROUTER_API_KEY` | OpenRouter API key |
| `OPENAI_API_KEY` | OpenAI API key |
| `DASHSCOPE_API_KEY` | Alibaba Cloud DashScope API key |
| `FORCE_MOCK` | Set `true` to force deterministic offline mode |
| `USE_LIGHTWEIGHT_EMBEDDINGS` | Defaults to `true` (384-dim low-RAM embeddings for free-tier hosts) |
| `TEAM_API_KEYS` | Optional comma-separated `user_id:api_key:role1|role2` RBAC keys |

---

## Quick Start

### Local

```bash
git clone https://github.com/Sushanth-Patel/Retrieval-Augmented-Generation-Pipeline.git
cd Retrieval-Augmented-Generation-Pipeline

python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate

pip install -r requirements.txt
cp .env.example .env             # Optional: add API keys

python app.py
```

Open **`http://localhost:8000`**.

### Docker

```bash
docker build -t rag-pipeline .
docker run -p 8000:8000 --env-file .env rag-pipeline
```

### Tests

```bash
pytest
```

---

## Project Structure

```text
├── app.py                     # FastAPI application & REST endpoints
├── phase0_naive_rag.py        # Baseline naive RAG implementation
├── phase1_agent_loop.py       # Tool-using agent loop prototype
├── phase3_langgraph_agent.py  # Production LangGraph agent graph
├── core/
│   ├── auth.py                # Bearer authentication & RBAC
│   ├── bm25.py                # BM25 lexical index & RRF fusion
│   ├── chunker.py             # Semantic & naive document chunkers
│   ├── document_parser.py     # Multi-format parser (PDF, DOCX, XLSX, MD, TXT, JSON)
│   ├── guardrails.py          # Input injection screening & PII redaction
│   ├── llm_client.py          # Multi-provider fallback & rate limiter
│   ├── memory.py              # Per-user conversation memory
│   ├── reranker.py            # Result reranking
│   ├── vector_store.py        # Lazy-loaded ChromaDB + hybrid retrieval
│   └── web_search.py          # Live web grounding (ddgs)
├── eval/                      # Benchmark suite & persisted results
├── static/                    # Modern Light/Dark web UI (HTML, CSS, JS)
├── tests/                     # Unit, API & E2E UI tests
├── Dockerfile                 # Container build definition
└── render.yaml                # Render deployment blueprint
```

---

## Author

Built by **[Sushanth Patel](https://github.com/Sushanth-Patel)**. Contributions and issues are welcome on [GitHub Issues](https://github.com/Sushanth-Patel/Retrieval-Augmented-Generation-Pipeline/issues).
