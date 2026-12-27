# Retrieval-Augmented Generation (RAG) Pipeline

A production-oriented **Agentic RAG** application built with **FastAPI**, **LangGraph**, **ChromaDB**, and **BM25 hybrid search**, complete with a modern Light/Dark web workspace, multi-format document management, security guardrails, live web grounding, and automated evaluation benchmarks.

---

## Key Features

- **Hybrid Retrieval:** Combines ChromaDB vector search with BM25 lexical scoring and RRF fusion.
- **Multi-Mode Agentic Routing:** LangGraph agent decides when to retrieve locally, search the web, or respond directly.
- **Full Document Lifecycle:** Upload, parse, chunk, and query PDF, DOCX, XLSX, MD, TXT, and JSON files.
- **Security Guardrails:** Input prompt-injection screening and output PII redaction.
- **Multi-Provider LLM Fallback:** Supports Groq, Gemini, OpenRouter, OpenAI, and DashScope with offline mock mode.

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
git clone https://github.com/Sushanth-Patel/RAG.git
cd RAG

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

Built by **[Sushanth Patel](https://github.com/Sushanth-Patel)**. Contributions and issues are welcome on [GitHub Issues](https://github.com/Sushanth-Patel/RAG/issues).

---

## License

Licensed under the [MIT License](./LICENSE).
