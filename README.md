# Student Helper Agent (LangChain)

## Current Status
This repository currently contains an early prototype CLI application with a validated backend foundation, persistent local conversation storage, and a FastAPI JSON API foundation. Web frontend and streaming endpoints are planned but not yet implemented.

## Current Features
- Terminal-based chat with a LangChain/LangGraph agent
- Single authoritative system prompt with instruction hierarchy
- Input guardrails that reject empty/oversized input and obvious prompt-injection or secret-disclosure requests before model calls
- Bounded runtime with configurable step/recursion/tool-call limits, request timeout, and limited provider retry/backoff
- Safe runtime error codes and UI-consumable tool/model events (start, completion, failure, latency)
- Validated structured study-plan output
- SQLite-backed sessions/messages with per-session isolation, delete cascade, and a bounded model context window
- Persistent LangGraph checkpointer scoped by session id
- FastAPI JSON API with health, session CRUD/messages, and non-streaming chat endpoints
- Standard API error envelope, explicit Pydantic response models, and configurable CORS origin
- Google Gemini model integration through Google AI Studio
- Typed, validated tools for:
  - Course schedule lookup and course listing
  - AI terminology lookup and glossary search
  - Bounded study-hour calculation
  - Deterministic, validated study-plan creation
- Shared Pydantic domain models and JSON seed data
- Manual tool smoke script and automated unit tests

## Prerequisites
- Python 3.14 (or a compatible recent Python version)
- A Google AI Studio API key
- PowerShell on Windows (commands below use Windows paths)

## Setup
1. Create and activate a virtual environment:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

2. Install dependencies:

```powershell
python -m pip install -r requirement.txt
```

3. Create a local `.env` file:

```powershell
Copy-Item .env.example .env
```

Then open `.env` and replace the placeholder with your own Google AI Studio API key. Optional runtime limits and the SQLite database path are documented in `.env.example`.

> Never commit `.env` or share your API key. If a key has been exposed, rotate it in Google AI Studio.

## Run the CLI

```powershell
python main.py
```

Type `exit` to stop the CLI. The CLI reuses the local `student-1` session, so accepted turns persist across restarts in the configured SQLite database.

## Run the API

```powershell
python -m uvicorn api.main:app --reload --host 127.0.0.1 --port 8000
```

Endpoints are prefixed with `/api/v1`. Interactive API docs are available at `http://127.0.0.1:8000/docs`. Set `FRONTEND_ORIGIN` in `.env` to the browser origin allowed by CORS (default `http://localhost:3000`).

Available now:

- `GET /api/v1/health`
- `POST /api/v1/sessions`, `GET /api/v1/sessions`, `GET /api/v1/sessions/{session_id}`, `GET /api/v1/sessions/{session_id}/messages`, `DELETE /api/v1/sessions/{session_id}`
- `POST /api/v1/chat` with optional `session_id` and required `message`

Streaming chat and data endpoints are planned in later tasks.

## Local Persistence
Conversation sessions and messages are stored in `data/student_helper.db` by default. Set `DATABASE_PATH` in `.env` to use another local path. Set `MAX_CONTEXT_MESSAGES` to control how many recent messages are sent to the model; the full history remains available from the repository.

## Manual Tool Smoke Check

```powershell
python test_tools.py
```

This script is a manual smoke check only; the default automated pytest suite does not call real providers.

## Automated Tests and Quality Checks (CI-ready)

Run from the repository root with the project virtual environment activated.

```powershell
# Full automated suite (unit + integration, no real API calls)
python -m pytest -q

# Targeted suites
python -m pytest -q tests/unit
python -m pytest -q tests/integration

# Compile check for key runtime modules
python -m py_compile agent/runtime.py api/main.py main.py
```

Pytest is configured via `pytest.ini` (`testpaths = tests`) so CI can run `python -m pytest -q` without extra path arguments.

## Regression Test Policy

- Any bug fix or behavior change must include a regression test when feasible.
- Tests must use fixtures/fakes/mocks for model/provider behavior; no real external API calls in the default suite.
- Prefer unit tests for pure logic (tools/services/schemas/config/guardrails) and integration tests for API/agent/persistence flows.
- A task is not complete until the relevant automated checks pass locally.

## Guardrail Locations

- Prompt layer (`agent/prompts.py`): role, instruction hierarchy, tool-use rules, unavailable-info behavior, and refusal rules.
- Validation layer (`agent/guardrails.py`, `main.py`): trim/empty/length checks and blocked secret-disclosure or instruction-override requests before model invocation.
- Middleware/runtime layer (`agent/builder.py`, `agent/runtime.py`, `agent/events.py`): model/tool call limits, recursion limit, request timeout, bounded retry/backoff, safe error codes, and tool/model events.
- API layer (`api/`): Pydantic request/response models, session-scoped chat, standard error envelope, global exception handlers, and configured CORS origin.
- Tool/service layer (`tools/`, `services/`, `agent/structured_output.py`): typed, bounded tool arguments, grounded structured results, and validated study-plan output.

Runtime failures use safe codes (`LIMIT_EXCEEDED`, `TIMEOUT`, `PROVIDER_ERROR`, `TOOL_ERROR`, `VALIDATION_ERROR`, `UNEXPECTED_ERROR`) and never expose raw provider errors.

Guardrails reduce risk but are not a perfect prompt-injection defense.

## Dependency Baseline
`requirement.txt` pins the versions used by the local `.venv`, including the FastAPI/Uvicorn API dependencies added in IMP-009. Automated tests and project structure are described above.

## Development Documentation
Implementation is governed by:

- `agent.md` — development rules for coding agents
- `spec.md` — product and technical requirements
- `plan.md` — phased implementation strategy
- `task.md` — task backlog and status
