# task.md — Development Task Backlog

## Status Legend
- **Pending** — not started
- **In Progress** — actively being implemented
- **Completed** — acceptance criteria verified
- **Blocked** — cannot proceed until dependency/issue resolved

## Rules
- Implement only the requested task and its necessary dependencies.
- Do not mark Completed until acceptance criteria are verified.
- Update status, verification notes, and discovered follow-ups after implementation.
- Traceability uses IDs from `spec.md` (FR/NFR/SEC/UI/API/AG/DATA/OBS/TEST).

---

# Phase 1 — Project Improvements

## IMP-001 — Repository Hygiene & Reproducible Dependencies
- **Title:** Stable project baseline and dependency manifest
- **Description:** Replace empty/ambiguous dependency setup and incomplete ignore rules with a reproducible, safe baseline. Add `.env.example`, corrected ignore rules, and initial README.
- **Objective:** Make the project installable and safe to share without exposing secrets.
- **Requirements:** Create `.env.example` with placeholder variable names only; create a pinned dependency manifest (prefer `requirements.txt` or `pyproject.toml` as one source of truth); expand `.gitignore` (env variants, venv, caches, build artifacts, node_modules, coverage); create a minimal README with setup/run/test notes based on current reality. Do not include secret values.
- **Implementation guidance:** Inspect installed versions from `.venv` where needed; pin compatible versions; keep existing app runnable. If renaming `requirement.txt` is required, note migration clearly.
- **Files likely affected:** `requirement.txt` (or replacement), `.gitignore`, new `.env.example`, new `README.md`.
- **Dependencies:** None.
- **Acceptance criteria:**
  - A fresh environment can install dependencies from the manifest.
  - `.env.example` contains no real secret values.
  - `.gitignore` prevents `.env`, `.venv`, caches, build artifacts from tracking.
  - README accurately describes current prototype state.
- **Definition of Done:** Installation verified, files added, no secrets in docs, task status updated.
- **Priority:** Critical
- **Status:** Completed
- **Verification notes:** Added `.env.example`, pinned 49 dependencies in `requirement.txt`, expanded `.gitignore`, and created `README.md`. Verified manifest syntax (49 pinned lines, 0 invalid), Python syntax with `py_compile`, no non-placeholder secrets in changed files, required ignore patterns, and README contents. Clean isolated venv install succeeded with all 49 packages; `pip check` reported no broken requirements.
- **Traceability:** NFR-001, NFR-009, NFR-013, SEC-002, SEC-013, SEC-014

## IMP-002 — Configuration & Safe Logging Foundation
- **Title:** Centralized settings and redacted structured logging
- **Description:** Consolidate env loading/model config and introduce safe structured logging.
- **Objective:** Remove duplicate config logic and prevent secrets/sensitive data in logs.
- **Requirements:** Provide a config module with typed settings (API key presence check, model name, timeouts, limits, frontend origin, log level); remove unused duplicate prompt from settings; add logging setup using structured format; ensure exception logging redacts keys/tokens/headers; keep model initialization lazy/testable.
- **Implementation guidance:** Keep `get_model()` behavior compatible; injectable model factory for tests; no direct printing of config values.
- **Files likely affected:** `config/settings.py`, new `config/logging.py` or equivalent, `agent.py`, tests.
- **Dependencies:** IMP-001
- **Acceptance criteria:**
  - Missing API key raises a clear error without printing secret values.
  - Logs are structured and include no secret values.
  - Model can be overridden/mocked in tests.
- **Definition of Done:** Config tests pass; smoke run of CLI works; status updated.
- **Priority:** Critical
- **Status:** Completed
- **Verification notes:** Added typed settings, safe missing-key errors, injectable model factory, structured JSON logging with recursive redaction, safe CLI error logging, and 8 unit tests. Verified with `pytest -q tests/unit/test_config_logging.py` (8 passed), `py_compile`, secret-pattern scan, and a mocked CLI smoke run. Added pinned `pytest==9.2.0` dependency required by this task's tests.
- **Traceability:** NFR-002, NFR-010, SEC-001, SEC-004, TEST-002, OBS-001

## IMP-003 — Domain Schemas & Import-Safe Module Refactor
- **Title:** Clean Pydantic schemas and remove executable demo code
- **Description:** Refactor `schema.py` into a pure schema module; add domain models for tools/API/persistence.
- **Objective:** Make schemas reusable and testable without model calls at import.
- **Requirements:** Remove agent creation/invocation/prints from `schema.py`; define/refine `StudyPlan`, tool result models, chat message/session models, course/glossary models; use field constraints (min/max lengths, positive/finite numbers); ensure importing modules performs no network calls.
- **Implementation guidance:** Introduce `domain/` or `schemas/` package; keep backward-compatible import path temporarily if needed.
- **Files likely affected:** `schema.py`, new domain/schema modules, tests.
- **Dependencies:** IMP-001
- **Acceptance criteria:**
  - Importing schema/domain modules does not call LLM or print output.
  - Invalid data fails Pydantic validation with clear errors.
  - `StudyPlan` validation matches spec.
- **Definition of Done:** Schema tests pass; status updated.
- **Priority:** Critical
- **Status:** Completed
- **Verification notes:** Converted `schema.py` into an import-safe compatibility re-export module and added `domain/` Pydantic models for study plans, tool results, courses, glossary terms, chat messages/sessions, and preferences. Removed import-time agent creation, model invocation, and prints. Verified import safety via subprocess, `py_compile`, compatibility-model identity, secret-pattern scan, and `pytest -q tests/unit/test_domain_models.py tests/unit/test_config_logging.py` (22 passed). Models match the spec fields with validated lengths, non-empty strings, positive/finite numbers, and optional breakdown/generated_at fields.
- **Traceability:** DATA-001, DATA-002, DATA-003, DATA-004, DATA-005, DATA-006, FR-003, FR-032, FR-033, NFR-007, TEST-001

## IMP-004 — Course & Glossary Data Layer
- **Title:** Structured local data source and repository interfaces
- **Description:** Move hardcoded schedule/glossary data into structured seed data with repository access.
- **Objective:** Enable real data-driven tools/pages and future source changes.
- **Requirements:** Add structured seed data (JSON/YAML/SQLite seed) for courses and glossary; implement repositories with lookup/list/search methods; support aliases and normalization; preserve existing known values as baseline; no secrets in data.
- **Implementation guidance:** Keep data non-secret; ensure deterministic ordering; add validation for seed data shape.
- **Files likely affected:** new `data/` seed files, `persistence/repositories` or `services/data`, tests.
- **Dependencies:** IMP-003
- **Acceptance criteria:**
  - Known courses/terms resolve with case-insensitive lookup.
  - Unknown entries return not-found results without exceptions.
  - Listing/search returns structured data.
- **Definition of Done:** Repository tests pass; status updated.
- **Priority:** High
- **Status:** Completed
- **Verification notes:** Added JSON seed files for courses and glossary, a validated Pydantic seed loader with clear content-free errors, and read-only `CourseRepository`/`GlossaryRepository` APIs for lookup/list/search with case-insensitive alias handling, bounded user input, and deterministic ordering. Baseline schedule values and glossary definitions are preserved. Verified with `pytest -q tests/unit/test_repositories.py tests/unit/test_domain_models.py tests/unit/test_config_logging.py` (38 passed), `py_compile`, side-effect-free import check, direct load smoke check, and secret-pattern scan of all new files.
- **Follow-up:** Inline constants in `tools/student_tools.py` remain intentionally unchanged; replacing them with repository/service calls is scoped to IMP-005.
- **Traceability:** FR-010, FR-011, FR-012, FR-013, FR-014, FR-020, FR-021, FR-022, FR-023, FR-024, DATA-010, DATA-011, TEST-001

## IMP-005 — Tool Refactor, Validation & Expansion
- **Title:** Validated, typed tool layer backed by services
- **Description:** Refactor existing tools and add list/search study-plan capabilities as needed.
- **Objective:** Prevent invalid tool inputs and reduce hallucination risk via grounded structured results.
- **Requirements:** Refactor `course_schedule`, `define_term`, `study_hours` to typed structured results; add `list_courses`, `search_glossary`, and study-plan capability wiring; enforce input bounds; handle errors safely; tools call services/repositories—not inline data.
- **Implementation guidance:** Keep LangChain `@tool` decorators but delegate to service functions; define success/not-found/validation result models.
- **Files likely affected:** `tools/student_tools.py`, new service modules, tests.
- **Dependencies:** IMP-004
- **Acceptance criteria:**
  - Empty/too-long/invalid inputs are rejected safely.
  - Correct values return structured results with expected fields.
  - Unknown course/term returns explicit not-found result.
  - Study-hour calculation rejects non-positive, infinite, or excessive values.
- **Definition of Done:** Tool unit tests pass; status updated.
- **Priority:** Critical
- **Status:** Completed
- **Verification notes:** Replaced inline tool constants with service/repository-backed operations; refactored `course_schedule`, `define_term`, and `study_hours` to typed structured results; added `list_courses`, `search_glossary`, and `generate_study_plan`; registered all six tools with the agent. Added input bounds for query lengths, topic counts, hours, finiteness, and total hours, with explicit `INVALID_INPUT`/`NOT_FOUND` results. Verified with `pytest -q tests/unit` (85 passed), `py_compile`, manual `python test_tools.py` smoke run, agent registration test with a mocked `create_agent`, and a secret-pattern scan. README and manual smoke script updated.
- **Follow-up:** Prompt/guardrail refinement remains in IMP-006; runtime limits and tool events remain in IMP-007. The Windows console rendered the en dash in seed times as `?` during manual output only; seed files remain UTF-8.
- **Traceability:** FR-002, FR-010, FR-011, FR-012, FR-013, FR-014, FR-020, FR-021, FR-022, FR-023, FR-024, FR-030, FR-031, FR-032, FR-033, FR-034, SEC-007, SEC-008, AG-002, TEST-001

## IMP-006 — System Prompt, Instruction Hierarchy & Input Guardrails
- **Title:** Single authoritative prompt and prompt-injection defenses
- **Description:** Consolidate prompts and add guardrails for user input and untrusted content.
- **Objective:** Improve reliability and prevent instruction override/secret disclosure.
- **Requirements:** Create one prompt module with role/rules/tool-use/unavailable-info/instruction hierarchy; remove duplicate prompt strings; add input validation (trim/max length/empty check); add safe handling for prompts requesting system prompt/secrets/ignoring rules; document where each guardrail lives (prompt, middleware, validation layer).
- **Implementation guidance:** Treat tool/retrieved content as untrusted; do not claim perfect prevention—test expected refusal/ignore behavior.
- **Files likely affected:** new `agent/prompts.py`, `agent/guardrails.py`, `agent.py`, tests.
- **Dependencies:** IMP-002, IMP-005
- **Acceptance criteria:**
  - Only one system prompt definition is used by the agent.
  - Empty/oversized inputs are rejected before model call.
  - Injection-style test prompts do not reveal secrets/system instructions.
  - Unavailable-info behavior verified.
- **Definition of Done:** Guardrail tests pass; status updated.
- **Priority:** Critical
- **Status:** Completed
- **Verification notes:** Consolidated the inline prompt into `agent/prompts.py`; `agent/builder.py` is the only agent construction path and passes the single authoritative `SYSTEM_PROMPT`. Added `agent/guardrails.py` with trim/empty/max-length checks and safe refusal handling for obvious system-prompt/secret/instruction-override requests. `main.py` applies these validation-layer guardrails before `agent.invoke`. Documented prompt, validation, middleware/runtime, and tool/service guardrail locations in prompt/guardrail module docstrings and README. Verified with `pytest -q tests/unit tests/integration` (110 passed), `py_compile`, manual `python test_tools.py` smoke run, source scan confirming one production `SYSTEM_PROMPT` definition, mocked agent tests confirming rejected inputs never reach the model, and a secret-pattern scan on changed files.
- **Conflict resolution:** The target structure names `agent/prompts.py` and `agent/guardrails.py`, but the repository had a root `agent.py`; Python packages take precedence over same-named modules. Migrated the builder into the `agent/` package and re-exported `build_agent` from `agent/__init__.py`, preserving existing imports.
- **Follow-up:** Validation and prompt defenses reduce but do not eliminate prompt-injection risk; runtime limits, retries, and tool/status events remain in IMP-007.
- **Traceability:** AG-001, AG-003, AG-004, AG-005, AG-006, FR-006, SEC-005, SEC-006, SEC-007, NFR-003, TEST-003

## IMP-007 — Agent Runtime Limits, Error Handling & Tool Events
- **Title:** Bounded, observable agent execution with safe failures
- **Description:** Add execution limits, retries for transient failures, classified errors, and tool event emission.
- **Objective:** Prevent loops/runaway cost and provide UI-consumable status signals.
- **Requirements:** Configure max steps/recursion/tool calls and timeout; implement limited retry/backoff for transient provider errors; map errors to safe codes/messages; emit tool_start/tool_end/tool_error events; add structured-output validation for study plans.
- **Implementation guidance:** Use LangChain/LangGraph supported callbacks/middleware or runtime wrappers; avoid raw exception leakage.
- **Files likely affected:** `agent.py`, `agent/runtime.py`, `agent/events.py`, tests.
- **Dependencies:** IMP-006
- **Acceptance criteria:**
  - Loop/limit tests terminate with safe error.
  - Provider error test yields user-safe fallback.
  - Tool events emitted for start/end/failure.
  - Structured study-plan output validated.
- **Definition of Done:** Runtime tests pass; status updated.
- **Priority:** Critical
- **Status:** Completed
- **Verification notes:** Added LangChain middleware for model-call and tool-call limits with error exit, plus bounded `ModelRetryMiddleware` using class-name-only transient detection and configured backoff. Added `AgentRuntime` with configurable recursion limit, request timeout, classified safe error codes/messages, and structured tool/model/run events with latency. Added `agent/errors.py`, `agent/events.py`, and `agent/structured_output.py`; study-plan outputs are revalidated against the Pydantic schema and breakdown consistency checks before success is returned. Wired the CLI through `AgentRuntime`. Added runtime settings to `Settings`, `load_settings`, and `.env.example`. Verified with `pytest -q tests/unit tests/integration` (133 passed), `py_compile`, manual mocked-runtime smoke (`run_start`/`tool_start`/`tool_end`/`run_end`), manual `python test_tools.py` smoke, and a secret-pattern scan on changed files.
- **Conflict resolution:** The previous CLI called the compiled agent directly, so no runtime bounds/events existed and `run_agent_turn` could leak raw exceptions. Replaced that path with `AgentRuntime` while preserving the existing `build_agent` import surface and guardrail behavior.
- **Follow-up:** API event streaming and persistence remain in later tasks. The thread-based timeout returns a safe timeout to the caller but cannot forcibly terminate an already-running provider thread; provider-level `REQUEST_TIMEOUT_SECONDS` remains configured as the primary network bound. Live provider adversarial/rate-limit testing was not performed.
- **Traceability:** AG-007, AG-008, AG-009, AG-010, NFR-002, NFR-004, NFR-008, SEC-009, SEC-010, OBS-002, TEST-003

## IMP-008 — Session & Message Persistence
- **Title:** Persistent conversations with session scoping
- **Description:** Replace in-memory-only checkpointer with persistent session/message storage.
- **Objective:** Support conversation history, new sessions, deletion, and isolation.
- **Requirements:** Add SQLite schema for sessions/messages; implement repository CRUD; wire agent checkpointer/session id to persistence; add session metadata and message preview; enforce per-session isolation; delete session cascades messages.
- **Implementation guidance:** Keep CLI thread compatibility; configure DB path via settings; no secrets in DB records.
- **Files likely affected:** `persistence/*`, `agent.py`, `main.py`, tests.
- **Dependencies:** IMP-003, IMP-005
- **Acceptance criteria:**
  - Messages persist across process restarts.
  - Two sessions do not share history.
  - Session list/delete works through repository.
- **Definition of Done:** Persistence/integration tests pass; status updated.
- **Priority:** High
- **Status:** Completed
- **Verification notes:** Added SQLite schema and migration-safe initialization in `persistence/database.py`, chat session/message repositories with id validation, metadata redaction, titles, previews, chronological loading, and cascade delete, plus a standard-library `SQLiteCheckpointer` for LangGraph state. Added `ConversationService` for session CRUD/message recording/thread deletion and wired the CLI to a persisted `student-1` session with a persistent checkpointer. Added `DATABASE_PATH` and `MAX_CONTEXT_MESSAGES` settings and context-window middleware so full history is retained while model calls are bounded. Verified acceptance criteria directly: subprocess write/read proves messages survive process restarts; two explicit sessions retain separate histories; repository list/delete removes sessions, messages, and checkpointer state. Full targeted suite passed (`pytest -q tests/unit tests/integration`: 149 passed), along with `py_compile`, a manual mocked CLI/persistence smoke, `python test_tools.py`, and a secret-pattern scan on changed files (no secret-like literals found).
- **Conflict resolution:** `task.md` listed `agent.py`, but the authoritative agent builder is `agent/builder.py` after IMP-006; the existing `from agent import build_agent` surface was preserved. `langgraph-checkpoint-sqlite` is not installed and no new library was approved, so the checkpointer was implemented with the standard-library `sqlite3` against the configured SQLite database. CLI thread compatibility is preserved by mapping the original `student-1` thread id onto a persisted session id.
- **Follow-up:** API session/chat endpoints remain in IMP-009. Live provider conversation continuity was not exercised; verification used fake/stub agents. Existing local databases are upgraded in place to remove an obsolete checkpoint-write foreign key that blocked early intermediate writes.
- **Traceability:** FR-004, FR-005, FR-040, FR-041, FR-042, FR-043, FR-044, FR-045, DATA-004, DATA-005, SEC-012, TEST-003

## IMP-009 — FastAPI Application & Core Chat Endpoints
- **Title:** Backend API foundation
- **Description:** Add FastAPI app with health, sessions, and non-streaming chat endpoints.
- **Objective:** Provide stable contracts for frontend integration.
- **Requirements:** Implement `/health`, session CRUD/list/messages, `POST /chat`; use Pydantic request/response models; implement standard error envelope; add global exception handlers; configure CORS for dev origin; return session_id/tool events safely.
- **Implementation guidance:** Reuse agent runtime and persistence services; keep CLI calling service layer where practical.
- **Files likely affected:** new `api/` package, `main.py`/new API entry, tests.
- **Dependencies:** IMP-007, IMP-008
- **Acceptance criteria:**
  - API test client covers health, create/list/delete session, chat success/validation/error.
  - Error responses contain no stack traces/secrets.
  - CORS config present and configurable.
- **Definition of Done:** API tests pass; status updated.
- **Priority:** Critical
- **Status:** Completed
- **Verification notes:** Added an `api/` package with a `create_app` factory, `/api/v1` routers for health, session CRUD/messages, and non-streaming chat. All requests/responses use explicit Pydantic models; runtime and persistence are injectable so API tests use stubs and a temporary SQLite DB. Added the standard error envelope with global handlers for validation, not-found, HTTP, runtime failures, and unexpected errors, plus CORS limited to the configured `FRONTEND_ORIGIN`. Chat reuses `AgentRuntime` guardrails/events and `ConversationService` persistence, returns safe tool events, and creates a session when `session_id` is omitted. Verified every acceptance criterion with FastAPI `TestClient`: health succeeds; create/list/get/messages/delete session works; chat success persists user and assistant turns; empty/oversized input, unsafe prompts, unknown sessions, and runtime errors return the safe envelope; validation details omit input values; CORS allows only the configured origin. Full targeted suite passed (`pytest -q tests/unit tests/integration`: 156 passed), along with `py_compile`, `pip check` (no broken requirements), a 56-line pinned manifest check, a manual API smoke run, and a secret-pattern scan on changed files.
- **Conflict resolution:** The task mentioned `main.py`/new API entry; a new `api/main.py` provides the Uvicorn entry point while `main.py` remains the Phase 1 CLI smoke tool. FastAPI and Uvicorn were not installed, so pinned versions were added to `requirement.txt` because the task and `plan.md` explicitly approve the FastAPI API layer; no unapproved framework was introduced.
- **Follow-up:** Streaming endpoint remains in IMP-010 and courses/glossary/study-plan endpoints in IMP-011. Live provider/chat continuity was not exercised; API verification used stubbed agents and temporary storage.
- **Traceability:** FR-001, FR-007, FR-008, FR-040, FR-041, FR-042, FR-043, FR-044, FR-045, API-001, API-002, API-004, API-005, API-006, API-007, API-008, API-020, API-021, API-022, API-024, SEC-010, SEC-011, TEST-004

## IMP-010 — Streaming Chat Endpoint
- **Title:** SSE/NDJSON streaming for chat responses
- **Description:** Add `POST /chat/stream` with terminal success/error events.
- **Objective:** Enable responsive streaming UX in the frontend.
- **Requirements:** Emit session, assistant_delta, tool_start, tool_end, final, and error events; ensure stream closes on completion/error; validate input before streaming; no secrets in events.
- **Implementation guidance:** Choose SSE first; document event schema; include non-streaming fallback contract.
- **Files likely affected:** `api/routes/chat.py`, `agent/runtime.py`, tests.
- **Dependencies:** IMP-009
- **Acceptance criteria:**
  - Test verifies ordered event types and terminal event.
  - Tool status events do not expose internal prompts/secrets.
  - Invalid input fails before stream starts.
- **Definition of Done:** Streaming tests pass; status updated.
- **Priority:** High
- **Status:** Completed
- **Verification notes (2026-12-17):** Reconciled the tracking conflict: the implementation was already present and verified. `api/routes/chat.py` provides `POST /chat/stream` (SSE) with `session`, `assistant_delta`, `tool_start`, `tool_end`, `final`, and `error` events plus a non-streaming fallback contract; `tests/integration/test_api.py` verifies ordered event types and a terminal event, tool events without prompts/internal state/secrets, invalid input rejected before the stream starts, and terminal error events without secrets/tracebacks. `python -m pytest -q` => PASS (168 passed). The frontend consumes this contract via `apiClient.streamChat()` (see FE-003/FE-006). No backend code change was required for reconciliation.
- **Follow-up:** None. Status now matches the verified implementation; later streaming UX work is tracked under FE-006/FE-013.
- **Traceability:** FR-007, API-003, API-023, AG-008, TEST-004

## IMP-011 ? Courses, Glossary, and Study-Plan Endpoints
- **Title:** Data endpoints for grounded frontend features
- **Description:** Implement courses/glossary/study-plan generation endpoints.
- **Objective:** Support schedule, glossary, and planner UI with real backend data.
- **Requirements:** Implement API-009..API-014 (API-014 optional only if explicitly included); return 404 for unknown course/term; validate study-plan requests; return structured plan schema.
- **Implementation guidance:** Reuse IMP-003/IMP-005 services; do not duplicate logic.
- **Files likely affected:** `api/routes/courses.py`, `api/routes/glossary.py`, `api/routes/study_plans.py`, tests.
- **Dependencies:** IMP-005, IMP-009
- **Acceptance criteria:**
  - Endpoints return real data from repositories/services.
  - Unknown resources return standard 404 envelope.
  - Study-plan endpoint validates input and output schema.
- **Definition of Done:** Tests pass; task status updated.
- **Priority:** High
- **Status:** Completed
- **Verification notes (2026-12-16):** Confirmed IMP-005 and IMP-009 dependencies are completed. Added `api/routes/data.py` and registered it in `api/app.py` implementing `GET /api/v1/courses` (API-009), `GET /api/v1/courses/{course_id}` (API-010), `GET /api/v1/glossary` with optional `q` search (API-011), `GET /api/v1/glossary/{term}` (API-012), and `POST /api/v1/study-plans/generate` (API-013). Routes reuse existing `CourseRepository`/`GlossaryRepository` and `services.study_service.create_study_plan()`; no business logic duplicated. Added `StudyPlanGenerateRequest` schema and mapped structured `NOT_FOUND`/`INVALID_INPUT`/`VALIDATION_ERROR` results to the standard API error envelope (404/400); FastAPI/Pydantic request validation is handled by existing API validation handlers as standard 422 envelopes. Optional API-014 saved-plan endpoints were not implemented (explicitly optional, not required). Added integration tests for course list/lookup/not-found, glossary list/search/lookup/not-found, and study-plan generate success/validation errors. Checks: `py_compile` (changed Python files) passed; `pytest -q tests/integration/test_api.py` => 13 passed; `pytest -q tests/unit tests/integration` => 162 passed; changed-files secret-pattern scan found no secret-like literals.
- **Follow-up:** IMP-014 (saved study plans list/get) remains optional for a later task. No live provider calls were exercised; data endpoints use local seed data/services and existing TestClient integration patterns.
- **Traceability:** FR-010, FR-011, FR-012, FR-013, FR-014, FR-020, FR-021, FR-022, FR-023, FR-024, FR-030, FR-031, FR-032, FR-033, FR-034, FR-052, FR-053, FR-054, API-009, API-010, API-011, API-012, API-013, TEST-004

## IMP-012 ? Automated Test Suite & Quality Gates
- **Title:** Pytest unit/integration coverage and CI-ready checks
- **Description:** Organize unit/integration/API tests and add CI-ready commands.
- **Objective:** Establish regression protection before frontend work.
- **Requirements:** Add `tests/unit`, `tests/integration`; cover tools, schemas, config, guardrails, persistence, API; mock model/provider; add regression test policy; document commands in README.
- **Implementation guidance:** No real API calls in default test suite; use fixtures/fakes.
- **Files likely affected:** `tests/**`, `README.md`, config files.
- **Dependencies:** IMP-009, IMP-010, IMP-011
- **Acceptance criteria:**
  - `pytest` passes locally with no external API calls.
  - Coverage includes all critical modules.
  - Commands documented.
- **Definition of Done:** Full suite passes; status updated.
- **Priority:** High
- **Status:** Completed
- **Verification notes (2026-12-16):** Confirmed IMP-009/IMP-010/IMP-011 dependencies are completed. Audited existing automated suite structure (`tests/unit`, `tests/integration`) and confirmed it covers critical Phase 1 modules: tools (`test_tools.py`), schemas/domain models (`test_domain_models.py`, `test_structured_output.py`), config/logging (`test_config_logging.py`), guardrails/prompt/runtime safety (`test_guardrails.py`, `test_errors.py`, `test_runtime.py`, `test_events.py`, integration `test_agent_guardrails.py`), persistence/checkpointer/context (`test_chat_repositories.py`, `test_checkpointer.py`, `test_context_window.py`, integration `test_session_persistence.py`), services/repositories (`test_services.py`, `test_repositories.py`), and API endpoints/streaming/errors (`integration/test_api.py` including IMP-011 data endpoints). No real provider/API calls are used: tests use stubs/fakes/FakeMessagesListChatModel, injectable app/runtime deps, and FastAPI `TestClient` with temporary SQLite DBs. Added CI-ready `pytest.ini` (`testpaths = tests`, `-ra`) so `python -m pytest -q` runs the default suite. Updated README with automated test/quality commands and a regression-test policy (bug-fix regression tests, no real external API calls in default suite). Checks: `python -m py_compile agent/runtime.py api/main.py main.py` => PASS; `python -m pytest -q` => 162 passed; `python -m pytest -q tests/unit tests/integration` => 162 passed; changed-files secret-pattern scan found no secret-like literals.
- **Follow-up:** IMP-013 still needs observability/tracing hooks and Phase 1 gate review. Optional coverage tooling (e.g., pytest-cov) is not added because no task/spec requires a new dependency; CI can run the documented pytest commands.
- **Traceability:** TEST-001, TEST-002, TEST-003, TEST-004, NFR-006, NFR-007, NFR-008

## IMP-013 ? Observability Hooks & Phase 1 Verification
- **Title:** Tracing/metrics hooks and Phase 1 gate review
- **Description:** Finalize structured logging fields, optional LangSmith integration, latency/token metadata hooks, and Phase 1 verification.
- **Objective:** Close Phase 1 with verified readiness for frontend.
- **Requirements:** Add request/session IDs in logs; latency logs for model/tools; optional LangSmith env flags default off; verify all Phase 1 Critical/High tasks; document Phase 1 results and any assumptions.
- **Implementation guidance:** Keep sensitive data out of traces/logs.
- **Files likely affected:** `observability/*`, `config/*`, docs, `task.md`.
- **Dependencies:** IMP-012
- **Acceptance criteria:**
  - Logs include basic tracing fields without secrets.
  - Phase 1 exit criteria verified and recorded.
  - No frontend implementation started before gate passes.
- **Definition of Done:** Gate review documented; status updated.
- **Priority:** Medium
- **Status:** Completed
- **Verification notes (2026-12-16):** Confirmed IMP-012 dependency is completed. Added minimal observability hooks: API request middleware (`api/app.py`) generates/propagates `X-Request-ID` and logs structured `api_request_start/end/error` fields (request_id, method, path, status_code, latency_ms) without bodies/headers/secrets; chat routes log request_id + session_id + latency/safe error code; agent events (`agent/events.py`) now include session_id and latency (tool/model already timed) plus optional safe numeric token-usage metadata when provider responses expose it (no prompts/content logged). Added opt-in LangSmith/LangChain tracing hook (`observability/tracing.py`, `configure_tracing`) controlled by `LANGSMITH_TRACING` setting/default `false` (`config/settings.py`, `.env.example`); no tracing secrets stored in code/docs. Existing redaction/structured JSON logging preserved (`config/logging.py`). Updated README observability notes. Tests updated: settings default/parse for `LANGSMITH_TRACING`, event session_id/token-usage safety, API health asserts `X-Request-ID`. Checks: `python -m py_compile config/settings.py config/logging.py agent/events.py agent/runtime.py api/app.py api/errors.py api/routes/chat.py main.py observability/__init__.py observability/tracing.py tests/unit/test_config_logging.py tests/unit/test_events.py tests/integration/test_api.py` => PASS; `python -m pytest -q tests/unit/test_config_logging.py tests/unit/test_events.py tests/integration/test_api.py` => 29 passed; `python -m pytest -q` => 164 passed. Phase 1 gate review (verified): IMP-001..IMP-013 all marked Completed (all Phase 1 IMP tasks; no incomplete Critical/High Phase 1 IMP tasks remain). No frontend implementation started (`frontend/` directory absent). `.env.example` exists; `.gitignore` covers env/artifacts/local DB; no secrets added to tracked code/docs (changed-files scan clean). Structured logging and guardrails active; CLI path preserved; API/TestClient smoke + full pytest pass.
- **Follow-up:** Owner action still required to rotate the pre-existing local `.env` Google API key value (local secret, not committed). LangSmith hook is env-flag only (default off) and does not add a LangSmith SDK dependency; if full LangSmith SDK integration is desired later, add as a justified dependency/task. Token-usage metadata is best-effort and depends on provider response metadata availability.
- **Traceability:** OBS-001, OBS-002, OBS-003, OBS-004, OBS-005, NFR-008, SEC-004

---

# Phase 2 — Frontend Development

> **Gate:** Start these tasks only after all Phase 1 Critical/High tasks are Completed and Phase 1 exit criteria verified.

## FE-001 ? Frontend Foundation
- **Title:** Next.js + TypeScript + Tailwind + design tokens
- **Description:** Scaffold the web app and implement design system tokens.
- **Objective:** Establish a maintainable, premium visual foundation.
- **Requirements:** Create `frontend/` with Next.js app router, TypeScript strict, Tailwind config using tokens from spec, global styles, theme variables, linting/formatting.
- **Implementation guidance:** Pin dependencies; no UI pages beyond a placeholder shell in this task.
- **Files likely affected:** `frontend/**`, `package.json`, `tsconfig.json`, Tailwind config.
- **Dependencies:** IMP-013, Phase 1 gate
- **Acceptance criteria:**
  - `npm run build` succeeds.
  - Tokens implemented for light/dark themes.
  - No API keys or secrets in frontend config.
- **Definition of Done:** Build verified; status updated.
- **Priority:** Critical
- **Status:** Completed
- **Verification notes (2026-12-16):** Confirmed IMP-013/Phase 1 gate dependency is completed and no frontend existed before this task. Scaffolded `frontend/` with Next.js App Router + TypeScript strict + Tailwind CSS v4 + ESLint (`create-next-app@15.3.3`, no git init). Pinned `frontend/package.json` dependency/devDependency versions to exact installed versions (no `^`/`~`). Implemented UI-001 design tokens in `frontend/app/globals.css` (light `:root` + `.dark` + `prefers-color-scheme: dark` fallback) including spec colors, Inter/JetBrains Mono font vars, type/spacing/radius/shadow/motion tokens, focus-visible styling, and `prefers-reduced-motion` handling; mapped tokens via Tailwind v4 `@theme inline`. Updated `frontend/app/layout.tsx` to load Inter/JetBrains Mono and set metadata; replaced boilerplate with a minimal placeholder shell in `frontend/app/page.tsx` (no product pages/nav/API integration). Added `frontend/.env.example` (public API base URL placeholder only) and adjusted `frontend/.gitignore` to keep env files ignored while allowing `.env.example`. Added frontend README notes. Smallest safe spec/tooling resolution: Tailwind v4 scaffold uses CSS-first token config (`globals.css` + `postcss.config.mjs`) rather than `tailwind.config.*`; tokens are implemented there instead of adding a redundant config file. Checks: `npm run lint` (frontend) => PASS; `npm run build` (frontend) => PASS (static build). Secret-pattern scan over frontend source/config files (excluding `node_modules`, `.next`, lockfile) => no secret-like literals found.
- **Follow-up:** FE-002 should build app shell/navigation/theme toggle on this foundation. `create-next-app` reported Next `15.3.3` has a security advisory and npm reported audit vulnerabilities; upgrade/pin to a patched Next version in a dedicated follow-up task after compatibility check (do not block FE-001 foundation). No backend API client/data fetching added yet (FE-003+).
- **Traceability:** UI-001, NFR-005, NFR-006, SEC-003

## FE-002 — App Shell, Navigation & Theme
- **Title:** Main layout with responsive navigation
- **Description:** Build AppShell, sidebar/drawer, header, theme toggle, and navigation structure.
- **Objective:** Provide consistent product navigation across all pages.
- **Requirements:** AppShell with sidebar (desktop), drawer (mobile), header with new chat/theme controls; nav items Dashboard/Chat/Planner/Schedule/Glossary/Settings; active states; keyboard accessible; smooth transitions.
- **Implementation guidance:** Do not implement page contents in this task.
- **Files likely affected:** `frontend/app/layout.tsx`, `components/layout/*`.
- **Dependencies:** FE-001
- **Acceptance criteria:**
  - Navigation works on desktop and mobile.
  - Theme persists without storing secrets.
  - No horizontal overflow at 320px.
- **Definition of Done:** Manual responsive check + build; status updated.
- **Priority:** High
- **Status:** Completed
- **Verification notes (2026-12-16):** Confirmed FE-001 is completed and Phase 1 gate remains satisfied. Added a client `AppShell` with a fixed desktop sidebar (collapsible via header control, `aria-expanded`/`aria-controls`, full labels or `sr-only` labels when collapsed), a mobile drawer (`role="dialog"`, `aria-modal`, focus to first link, Escape dismissal, simple Tab focus trap, focus return to menu button), a 6-item bottom nav for mobile, a sticky header with a real `/chat` new-chat link and theme toggle, and a single semantic `main` landmark. Centralized the six required nav items in `frontend/lib/navigation.ts`; all route pages were left as placeholders only (FE-005+ will implement real contents). Implemented persisted theme preference via `frontend/lib/theme.ts` and `ThemeProvider`: localStorage key `student-helper-theme` stores only `light`/`dark`/`system`, validates stored values, and applies `.dark`/`.light` plus `color-scheme`; `ThemeToggle` avoids hydration mismatch and has ARIA-labelled icon-only control. Smallest safe spec resolution: UI-010 calls for a collapsible sidebar, so the desktop sidebar was made collapsible without persisting that UI state (no extra storage/scope); no new libraries were added (tests use Node's built-in test runner). Added frontend tests under `frontend/tests/` and `npm test`; updated README. Checks: `npm test` => 8 passed; `npm run lint` => PASS; `npm run build` => PASS (11 static routes); secret-pattern scan over frontend source/config (excluding `node_modules`, `.next`, lockfile) => no secret-like literals. Headless Edge/CDP responsive verification at 320px: `innerWidth=320`, `document.documentElement.scrollWidth=320`, `body.scrollWidth=320`; drawer opened with dialog/modal attributes, first link focused, Escape closed it and focus returned to menu button. At 1280px: desktop sidebar present with 6 links, active `Study Planner`, mobile menu hidden, and collapse toggled width to 64px while keeping all links accessible via `sr-only` labels. Theme persistence checked via CDP: `localStorage['student-helper-theme']='dark'` survived reload and `.dark` was applied.
- **Follow-up:** FE-013 should replace/augment static contract checks with real component and E2E tests (drawer interactions, theme toggle, active routing) using the approved frontend test stack. FE-005/FE-006 chat, FE-007/FE-008 dashboard/schedule, FE-009 glossary, and FE-010 planner are now API-backed. FE-001 dependency advisory for Next `15.3.3` remains open as a separate upgrade task.
- **Traceability:** UI-010, UI-090, UI-095, NFR-005, NFR-006, SEC-003

## FE-003 ? Typed API Client & State Layer
- **Title:** Centralized backend integration client
- **Description:** Implement API client, error envelope handling, and shared data/state utilities.
- **Objective:** Ensure pages use real backend data consistently.
- **Requirements:** Typed client for all Phase 1 endpoints; base URL from env; error mapping; retry for transient failures; optional query/state library only if justified; no secrets in client/localStorage.
- **Implementation guidance:** Keep types aligned with API Pydantic models.
- **Files likely affected:** `frontend/lib/api/*`, `frontend/types/*`.
- **Dependencies:** FE-001, IMP-009, IMP-010, IMP-011
- **Acceptance criteria:**
  - Client methods exist for chat/stream/sessions/courses/glossary/study-plans.
  - Errors map to user-safe messages.
  - Base URL configurable via env.
- **Definition of Done:** Type-check/build passes; status updated.
- **Priority:** Critical
- **Status:** Completed
- **Verification notes (2026-12-17):** Confirmed FE-001, IMP-009, and IMP-011 are completed in `task.md`. IMP-010 task status was still Pending at the time of this work, but the backend streaming endpoint/contract already existed in code (`api/routes/chat.py` `/chat/stream` SSE + terminal events) and integration tests; FE-003 was implemented against that existing contract, and IMP-010 was later reconciled to Completed (see IMP-010 verification notes). Added typed frontend API contracts in `frontend/types/api.ts` aligned to current Pydantic/API schemas (health, sessions/messages, chat request/response, tool events, course/glossary/study-plan result shapes, stream event union, standard error envelope). Added centralized client in `frontend/lib/api/*`: env-configurable base URL (`NEXT_PUBLIC_API_BASE_URL`, trimmed trailing slash, default `http://127.0.0.1:8000/api/v1`), safe error mapping from standard envelope codes to user-safe messages, JSON request helper with timeout + transient GET retry, SSE parser, and `apiClient` methods for health/sessions CRUD/messages/chat/chat stream/courses/glossary/study-plan generate. `streamChat()` uses `/chat/stream` and falls back to non-streaming `/chat` on transport/parse failure (can be disabled). No secrets stored; no direct provider calls; no new dependencies. Smallest safe tooling resolution: enabled `allowImportingTsExtensions` in `frontend/tsconfig.json` for TS source imported by Node strip-types tests; fixed a BOM accidentally introduced in `frontend/package.json` during script editing. Added `frontend/tests/api-client.test.mjs` and updated `npm test` to run it with `--experimental-strip-types`. Checks: `npm test` (frontend) => PASS (16/16); `npm run lint` (frontend) => PASS; `npm run build` (frontend) => PASS.
- **Follow-up:** FE-005/FE-006 now consume `apiClient.streamChat()` and the typed regenerate contract; request abort/cancellation is wired for session switch/new chat. FE-007/FE-008/FE-009/FE-010 now consume typed data methods (`listSessions`, `listCourses`, `listGlossary`, `generateStudyPlan`). IMP-010 status reconciliation is complete (see IMP-010 verification notes).
- **Traceability:** API-030, API-031, API-032, API-033, API-034, API-035, SEC-003, FR-056

## FE-004 ? Reusable UI Primitives
- **Title:** Button, inputs, cards, dialogs, states, toasts
- **Description:** Build the reusable component library using shadcn/ui patterns and design tokens.
- **Objective:** Consistent UI and faster page implementation.
- **Requirements:** Implement/derive Button, Input, Textarea, Select, Card, Badge, Dialog/Drawer, Toast, Skeleton, EmptyState, ErrorState, focus styles, disabled states, loading states.
- **Implementation guidance:** Document prop contracts briefly in code/comments where appropriate.
- **Files likely affected:** `frontend/components/ui/*`.
- **Dependencies:** FE-001
- **Acceptance criteria:**
  - Components render correctly in light/dark theme.
  - Keyboard/focus/ARIA basics verified.
  - Loading/empty/error/disabled states available.
- **Definition of Done:** Component tests/build pass; status updated.
- **Priority:** High
- **Status:** Completed
- **Verification notes (2026-12-17):** Confirmed FE-001 is completed and design tokens exist in `frontend/app/globals.css` for both light/dark themes. Added reusable UI primitives under `frontend/components/ui/` (Button, Input, Textarea, Select, Card, Badge, Dialog, Drawer, Toast/ToastViewport, Skeleton, EmptyState, ErrorState) plus `frontend/components/ui/index.ts` exports and `frontend/lib/utils.ts` className helper. Components use existing tokenized Tailwind/CSS-variable classes (surface/foreground/border/primary/success/warning/danger/radius/shadow/motion) so they inherit light/dark themes without hardcoded secrets; Button supports loading/disabled/icon-only ARIA label; form controls support labels, hint/error text, `aria-invalid`, and `aria-describedby`; Dialog/Drawer implement modal semantics (`role=dialog`, `aria-modal`, labelled/description IDs), Escape close, focus trap, initial focus, and focus return; Toast viewport exposes `aria-live` and alert/status roles. Added static render component tests (`frontend/tests/ui-components.test.mjs`) using Node + `react-dom/server` (no new deps) covering render, disabled/loading/error/empty states, and key ARIA attributes. Updated `frontend/package.json` test script to include the new test file. Smallest safe constraint: no interactive browser/RTL test harness exists in frontend yet, so keyboard/focus trap behavior was verified by code inspection plus ARIA/structure tests; FE-013 should add real DOM interaction/E2E coverage. Checks: `npm test` (frontend) => PASS (23/23); `npm run lint` (frontend) => PASS; `npm run build` (frontend) => PASS.
- **Follow-up:** FE-013 should add React Testing Library/Playwright interaction tests for Dialog/Drawer focus trap, Escape handling, and Toast announcements. FE-005+ consumes these primitives instead of ad-hoc styles. The historical BOM issue is guarded by `frontend/scripts/check-encoding.mjs` (`npm run check:encoding`, also run by `pretest`); do not use PowerShell `Set-Content`/`Out-File` for UTF-8 source edits.
- **Traceability:** UI-080, UI-095, NFR-005

## FE-005 ? Chat Interface Core
- **Title:** Sessions and message thread with composer
- **Description:** Implement the main chat workspace.
- **Objective:** Deliver the core assistant interaction.
- **Requirements:** Session list, new chat, message thread, user/assistant bubbles, composer (Enter send, Shift+Enter newline), empty state with suggested prompts, markdown/code rendering, copy action, auto-scroll/jump-to-latest.
- **Implementation guidance:** Use non-streaming `/chat` first if stream task not yet done; streaming added in FE-006.
- **Files likely affected:** `frontend/app/chat/*`, `frontend/components/chat/*`.
- **Dependencies:** FE-003, FE-004, IMP-009
- **Acceptance criteria:**
  - User can send a message and see a real backend response.
  - Sessions can be listed/switched/created.
  - Empty/loading/error states implemented.
- **Definition of Done:** Component + manual smoke tests pass; status updated.
- **Priority:** Critical
- **Status:** Completed
- **Verification notes (2026-12-17):** Confirmed dependencies are completed (FE-003 typed API client, FE-004 UI primitives, IMP-009 chat/sessions persistence endpoints). Implemented chat workspace using real backend contracts via `apiClient` (non-streaming `POST /chat` for FE-005; FE-006 will add `/chat/stream`). Added `frontend/app/chat/page.tsx` mounting `ChatWorkspace`; new components `frontend/components/chat/chat-workspace.ts`, `message-bubble.ts`, `message-composer.ts`, `chat-markdown.ts`; and markdown/session helper `frontend/lib/chat/format.ts`. Features: session list (load/sort/select, empty/error/loading states), new-chat action, message thread with user/assistant bubbles, optimistic user message then real backend response, session creation on first send (`session_id` omitted) and session refresh after response, composer with Enter send / Shift+Enter newline / disabled+loading states, suggested prompts on empty thread, markdown rendering (paragraphs/headings/lists/inline code/strong/emphasis/links/fenced code blocks) with code-copy action, per-message copy action, auto-scroll on new messages and jump-to-latest control when scrolled up, and safe error states with retry for session/message load and send failures. No provider calls/direct provider access from frontend; no secrets/localStorage secrets added. Added tests `frontend/tests/chat-format.test.mjs` and `frontend/tests/chat-components.test.mjs`; updated frontend test script. Checks: `npm test` (frontend) => PASS (29/29); `npm run lint` (frontend) => PASS; `npm run build` (frontend) => PASS. Backend contract evidence (unchanged): `python -m pytest tests/integration/test_api.py -q` => PASS (10 passed).
- **Follow-up:** FE-006 added `/chat/stream` incremental rendering, tool-status chips/live region, in-place regenerate, and stream error/retry handling. Chat-specific browser smoke coverage now exercises real send/switch/keyboard behavior; full FE-013 coverage remains Pending. Current session list is loaded on mount/refresh (no realtime push). Copy actions use clipboard API and silently no-op/fallback on failure; add user-visible toast in a later UX pass if desired.
- **Traceability:** UI-030, FR-050, FR-005, API-002, API-004, API-005, API-006, API-007, API-008

## FE-006 ? Chat Streaming, Tool Status & Message Actions
- **Title:** Streaming UX and assistant status feedback
- **Description:** Add streaming responses, status indicators, regenerate, and robust error/retry UX.
- **Objective:** Make chat feel responsive and transparent.
- **Requirements:** Consume `/chat/stream`; show thinking/tool/processing/generating states; tool event chips without sensitive internals; regenerate last assistant; error state with retry; graceful fallback to non-streaming; terminal event handling.
- **Implementation guidance:** Use accessible live region for status updates.
- **Files likely affected:** `frontend/components/chat/*`, `frontend/lib/api/chat.ts`.
- **Dependencies:** FE-005, IMP-010
- **Acceptance criteria:**
  - Tokens render incrementally.
  - Tool status transitions visible and safe.
  - Stream error closes cleanly and offers retry.
- **Definition of Done:** Streaming test/manual verification passes; status updated.
- **Priority:** High
- **Status:** Completed
- **Verification notes (2026-12-17):** Dependency check: FE-005 is completed. IMP-010 was marked `Pending` at the time (tracking conflict) while the required streaming backend was already implemented (`/chat/stream` SSE + terminal/fallback contract in `api/routes/chat.py`, `frontend/lib/api/*`) and verified by backend integration tests; IMP-010 is now reconciled to Completed. Updated chat workspace to use `apiClient.streamChat()` (SSE) with `onEvent` incremental updates: assistant placeholder content appends on `assistant_delta`, session resolved on `session`, and terminal `final`/`error` handled. Added accessible status UI (`ToolStatusIndicator`, `aria-live`/`role=status`) with thinking/tool/processing/generating labels and safe tool chips (friendly labels only; no raw args/results/secrets). Added a dedicated `POST /chat/regenerate` endpoint and `apiClient.regenerateChat()` so regenerate replaces the last assistant message in place (no duplicate turn), with safe validation and error envelopes. Added stream/send error handling with retry (restores composer text for failed sends, restores regenerated assistant on failure, aborts in-flight stream on session switch/new chat). Existing API client fallback to non-streaming remains for transport/parse failures. No new dependencies; no secrets. Tests/checks: `npm test` (frontend) => PASS (34/34) including `chat-stream-ui.test.mjs` and `encoding-guard.test.mjs`; `npm run lint` (frontend) => PASS; `npm run build` (frontend) => PASS; `npm run test:e2e` => PASS (real headless-browser smoke covering incremental streaming, thinking/tool/generating status, clipboard copy, in-place regenerate, forced stream failure + retry, session switch, and 320px overflow); `python -m pytest -q` => PASS (168 passed, includes stream event-order/terminal/error and regenerate tests). Encoding guard (`frontend/scripts/check-encoding.mjs`) prevents BOM regressions.
- **Follow-up:** IMP-010 status reconciliation is complete. FE-013 remains Pending (full test matrix still outstanding); chat-specific real-browser smoke is already covered here and passes. Cross-browser manual UAT on target browsers remains an owner action. Session list is load/refresh based (no realtime push).
- **Traceability:** UI-030, FR-007, API-003, AG-008

## FE-007 — Student Dashboard
- **Title:** Product home/dashboard page
- **Description:** Build a student-focused dashboard with real data.
- **Objective:** Provide a useful landing experience beyond chat.
- **Requirements:** Welcome section, quick action cards, upcoming classes, recent conversations, study snapshot; skeleton/empty/error states; actions route to relevant pages.
- **Implementation guidance:** All data from APIs; no placeholder counts presented as real.
- **Files likely affected:** `frontend/app/page.tsx`, dashboard components.
- **Dependencies:** FE-004, FE-003, IMP-011
- **Acceptance criteria:**
  - Dashboard renders real data or honest empty states.
  - Quick actions navigate correctly.
  - Responsive layout works.
- **Definition of Done:** Tests/build pass; status updated.
- **Priority:** High
- **Status:** Completed
- **Verification notes (2026-12-17):** Confirmed dependencies FE-004, FE-003, and IMP-011 are Completed. Replaced the `/` and `/dashboard` placeholders with a typed client dashboard (`frontend/components/dashboard/dashboard-page.ts`) that loads real data through `apiClient.listSessions()` and `apiClient.listCourses()`; no env values or new dependencies were added. Smallest safe spec resolution: `plan.md` asks for plan counts from API, but no saved-plan list/get endpoint exists (IMP-014 is optional), so the study snapshot shows real sessions/courses counts and an explicit `Not available yet` label for plans instead of a fabricated count. Added a welcome header with date, four quick-action cards routed to `/chat`, `/planner`, `/schedule`, `/glossary`, upcoming classes from `/courses`, recent conversations from `/sessions`, and loading skeletons/empty/error-with-retry states. Acceptance evidence: (1) `DashboardView` unit tests render sample API data (`Python basics`, `What is RAG?`, `Monday, Wednesday`, `7-9 PM`, real counts) and honest empty states (`No classes available`, `No conversations yet`); the real-browser smoke confirms live mock `/courses` data and the empty conversations state. (2) Quick-action `href`s are asserted in unit tests and all four links are found in the real browser. (3) Responsive grid classes are asserted in unit tests and CDP at 320px confirms `document.documentElement.scrollWidth === window.innerWidth`. Checks: `npm test` => 41 passed; `npm run lint` => no warnings/errors; `npm run build` => PASS (11 static routes); `npm run test:e2e` => 1 passed (dashboard + chat smoke); `npm run check:encoding` => no BOM; full backend `pytest -q` => 168 passed. No provider calls, secrets, or raw errors in fixtures; browser smoke uses only localhost mocks.
- **Follow-up:** Cross-browser manual UAT on target browsers remains an owner action; automated verification used the available local Edge/Chrome CDP harness only.
- **Traceability:** UI-020, FR-051, FR-056

## FE-008 — Course Schedule Page
- **Title:** Schedule browsing interface
- **Description:** Build course list/cards and weekly view from backend data.
- **Objective:** Let students quickly check class timings.
- **Requirements:** Course cards, search/filter, weekly overview, not-found/empty states; data from `/courses`.
- **Implementation guidance:** Stack cards on mobile; no hardcoded schedule values.
- **Files likely affected:** `frontend/app/schedule/*`, `components/schedule/*`.
- **Dependencies:** FE-004, FE-003, IMP-011
- **Acceptance criteria:**
  - Known courses display real schedule details.
  - Search filters results.
  - Unknown query shows empty state.
- **Definition of Done:** Component tests/build pass; status updated.
- **Priority:** High
- **Status:** Completed
- **Verification notes (2026-12-17):** Confirmed dependencies FE-004, FE-003, and IMP-011 are Completed. Replaced the `/schedule` placeholder with a typed client schedule page (`frontend/components/schedule/schedule-page.ts`) that loads real data via `apiClient.listCourses()`; no hardcoded schedule values, no secrets, no new dependencies. Implemented course cards (name/days/time/location/notes), search/filter across name/aliases/day/time, responsive weekly overview grouped by day, and loading/empty/error-with-retry states. Acceptance evidence: (1) Unit tests render real course details (`Python`, `Monday, Wednesday`, `7-9 PM`, `LangChain`, `Saturday`, `3-6 PM`, location/notes) from sample API-shaped data; browser smoke on `/schedule` confirms real mock `/courses` data renders. (2) Unit tests verify filter by name/alias/day/time and rendered filtered result (`Python` shown, `LangChain` hidden, `1 course`); browser smoke types `python` and observes filtered results. (3) Unit test renders unknown query `biology` => `No matching courses` including the query; browser smoke types `biology` and observes the no-match empty state. Responsive check: CDP at 320px confirms `document.documentElement.scrollWidth === window.innerWidth` on `/schedule`. Checks: `npm test` => 47 passed; `npm run lint` => no warnings/errors; `npm run build` => PASS (11 static routes, `/schedule` built); `npm run test:e2e` => 1 passed (dashboard + schedule + chat smoke); `npm run check:encoding` => no BOM; full backend `pytest -q` => 168 passed.
- **Follow-up:** Cross-browser manual UAT on target browsers remains an owner action; automated verification used the available local Edge/Chrome CDP harness only.
- **Traceability:** UI-050, FR-052, FR-014, API-009, API-010

## FE-009 — AI Glossary Page
- **Title:** Searchable glossary interface
- **Description:** Build glossary search/list/detail UI.
- **Objective:** Help students explore AI terms.
- **Requirements:** Search field, term cards/list, definition detail, related terms chips, loading/no-results states; data from `/glossary`.
- **Implementation guidance:** Debounce search; keyboard accessible.
- **Files likely affected:** `frontend/app/glossary/*`, `components/glossary/*`.
- **Dependencies:** FE-004, FE-003, IMP-011
- **Acceptance criteria:**
  - Search returns real backend results.
  - Definitions render clearly.
  - No-results state is user-friendly.
- **Definition of Done:** Tests/build pass; status updated.
- **Priority:** Medium
- **Status:** Completed
- **Verification notes (2026-12-17):** Confirmed dependencies FE-004, FE-003, and IMP-011 are Completed. Replaced the `/glossary` placeholder with a typed client glossary page (`frontend/components/glossary/glossary-page.ts`) that loads real data via `apiClient.listGlossary()` (`GET /glossary?q=`); no hardcoded definitions, no secrets, no new dependencies. Implemented a 250ms debounced search with `AbortController` cancellation of stale requests, keyboard-accessible native term buttons and related-term chip buttons, a definition detail panel with category/aliases/example/related terms, and loading/empty/no-results/error-with-retry states. No spec conflict required resolution; related chips select an already-loaded term by id/name/alias or start a new backend search when the term is not loaded, staying within the existing `/glossary` contract. Acceptance evidence: (1) Unit tests assert the search input reflects the query, the source contract uses `listGlossary(query, controller.signal)` with abort + debounce, and a browser smoke types `llm` and observes only the real LLM definition with `1 term`; (2) Unit tests render real API-shaped definitions for Agent/Tool/LLM, selected detail heading, aliases, example, and `aria-label`ed related chips, and the browser smoke confirms real backend definitions render; (3) Unit test renders query `biology` with empty results => `No results found` plus the query and a friendly hint, and the browser smoke observes the same no-results state. Responsive check: CDP at 320px confirms `document.documentElement.scrollWidth === window.innerWidth` on `/glossary`. Checks: `npm test` => 54 passed; `npm run lint` => no warnings/errors; `npm run build` => PASS (11 static routes, `/glossary` built); `npm run test:e2e` => 1 passed (dashboard + schedule + glossary + chat smoke); `npm run check:encoding` => no BOM; full backend `pytest -q` => 168 passed.
- **Follow-up:** Cross-browser manual UAT on target browsers remains an owner action; automated verification used the available local Edge/Chrome CDP harness only.
- **Traceability:** UI-060, FR-054, FR-024, API-011, API-012

## FE-010 — Study Planner Page
- **Title:** Structured study-plan generation UI
- **Description:** Build the planner form and structured result presentation.
- **Objective:** Make study planning intuitive and useful.
- **Requirements:** Topic input/chips, hours per topic/total hours, generate button, inline validation, plan card with ordered topics/total/tip, copy/regenerate/save (if backend supports), loading/error states.
- **Implementation guidance:** Call `/study-plans/generate`; validate client and server side.
- **Files likely affected:** `frontend/app/planner/*`, `components/planner/*`.
- **Dependencies:** FE-004, FE-003, IMP-011
- **Acceptance criteria:**
  - Valid input produces a validated structured plan from backend.
  - Invalid input shows inline errors.
  - Regeneration works.
- **Definition of Done:** Tests/build pass; status updated.
- **Priority:** High
- **Status:** Completed
- **Verification notes (2026-12-17):** Confirmed dependencies FE-003, FE-004, and IMP-011 are Completed. Replaced the `/planner` placeholder with a typed client planner (`frontend/components/planner/planner-page.ts`) that generates real plans via `apiClient.generateStudyPlan()` (`POST /study-plans/generate`); no hardcoded plans, no secrets, no new dependencies. Added one-topic-per-line/comma topic parsing with chips-style hint, hours-per-topic vs total-hours modes, client-side validation mirroring backend bounds (1–50 topics, 200-char topic limit, 0–24 per-topic hours, 0–480 total hours), inline `aria-invalid`/`aria-describedby` errors, bounded aborts for stale requests, and structured result cards with ordered topics, per-topic/total hours, tip, copy, and regenerate actions. Save remains intentionally unavailable because API-014 saved-plan endpoints are optional/unimplemented in IMP-011; the form states this honestly instead of faking persistence. Smallest safe spec resolution: UI-040 allows hours per topic OR total hours and save only if persistence is enabled, so both hour modes are supported and save is omitted with an explicit notice rather than adding a new endpoint/state. Acceptance evidence: (1) Browser smoke types two real topics with 2 hours each and observes the backend-validated plan with ordered topics, `4 hours total`, the backend tip, and `Plan ready`; unit tests render the same structured plan and assert the typed `generateStudyPlan(payload, controller.signal)` contract; (2) Browser smoke clears topics, submits, and observes `Add at least one topic.` with `aria-invalid="true"`; unit tests cover empty/too-many/overlong topics and invalid hour bounds; (3) Browser smoke clicks Regenerate and observes the changed backend-generated tip. Copy writes the plain-text plan to the clipboard with `Copied` feedback. Loading (skeleton), empty, and safe error+retry states are covered by unit tests. Responsive check: CDP at 320px confirms `document.documentElement.scrollWidth === window.innerWidth` on `/planner`. Checks: `npm test` (frontend) => 62 passed; `npm run lint` => no warnings/errors; `npm run build` => PASS (11 static routes, `/planner` built); `npm run test:e2e` => 1 passed (dashboard + schedule + glossary + planner + chat smoke); `npm run check:encoding` => no BOM; full backend `pytest -q` => 168 passed.
- **Follow-up:** Cross-browser manual UAT on target browsers remains an owner action; automated verification used the available local Edge/Chrome CDP harness only. If API-014 saved plans are implemented later, add an explicit Save action to this page.
- **Traceability:** UI-040, FR-053, FR-032, FR-033, FR-034, API-013, API-014

## FE-011 — Settings & Personalization
- **Title:** Settings page
- **Description:** Implement appearance and conversation preferences without exposing secrets.
- **Objective:** Give users control over local experience and data.
- **Requirements:** Theme control, show/hide tool status, default study hours preference, clear local UI state with confirmation, session deletion via chat/session UI integration; no API key fields.
- **Implementation guidance:** Store only non-sensitive preferences locally.
- **Files likely affected:** `frontend/app/settings/*`, settings components.
- **Dependencies:** FE-002, FE-003, FE-005
- **Acceptance criteria:**
  - Preferences persist and apply.
  - Destructive actions require confirmation.
  - No provider config/secrets shown.
- **Definition of Done:** Tests/build pass; status updated.
- **Priority:** Medium
- **Status:** Completed
- **Verification notes (2026-12-18):** Confirmed dependencies FE-002, FE-003, and FE-005 are Completed. Replaced the `/settings` placeholder with a typed settings page (`frontend/components/settings/settings-page.ts`) providing theme control (Light/Dark/System via the existing theme provider), a show/hide tool status preference, a default study hours preference, and a “Reset local preferences” action protected by an accessible confirmation dialog. No provider/API-key/secret fields were added and no direct provider calls were introduced. Preferences are stored only as non-sensitive local values (`student-helper-theme`, `student-helper-show-tool-status`, `student-helper-default-study-hours`) with safe parsing/bounded defaults. Smallest safe spec-consistent integration: “session deletion via chat/session UI integration” is satisfied by adding a per-session Delete control in the chat session list that calls the existing typed `apiClient.deleteSession()` only after confirmation; Settings explains this and offers only local-UI reset (destructive confirm). The chat workspace now honors the tool-status preference, and the planner pre-fills its hours input from the default hours preference. Acceptance evidence: (1) Unit tests cover persisted/parsed preference values and the settings UI shows theme controls, tool-status checkbox, and default-hours input; browser smoke changes theme/tool-status/default hours, reloads `/settings`, and confirms values persist and apply (`localStorage` keys + dark class + reloaded control values). (2) Unit tests and browser smoke confirm destructive actions require confirmation dialogs (local reset and session delete). (3) Unit/source assertions and browser smoke confirm no API-key/password/secret/token fields; encoding checks confirm no BOM. Checks: `npm test` (frontend) => 69 passed; `npm run lint` => no warnings/errors; `npm run build` => PASS (11 static routes, `/settings` built); `npm run test:e2e` => 1 passed (dashboard + schedule + glossary + planner + settings + chat smoke); `npm run check:encoding` => no BOM; full backend `pytest -q` => 168 passed.
- **Follow-up:** Cross-browser manual UAT on target browsers remains an owner action; automated verification used the available local Edge/Chrome CDP harness only.
- **Traceability:** UI-070, FR-055, DATA-006, SEC-003

## FE-012 — Responsive & Accessibility Polish
- **Title:** Cross-device and accessible UX pass
- **Description:** Verify and fix responsive/accessibility issues across all pages.
- **Objective:** Meet spec responsiveness and WCAG-aligned usability.
- **Requirements:** Test 320px/mobile/tablet/desktop; keyboard navigation; focus rings; ARIA labels; contrast; reduced motion; no overflow; component state audit.
- **Implementation guidance:** Use browser tooling and automated checks where available.
- **Files likely affected:** Global styles/components across `frontend/**`.
- **Dependencies:** FE-005, FE-006, FE-007, FE-008, FE-009, FE-010, FE-011
- **Acceptance criteria:**
  - No horizontal overflow at 320px.
  - All interactive controls keyboard reachable.
  - Automated accessibility checks show no critical violations on key pages.
- **Definition of Done:** Audit results documented; status updated.
- **Priority:** High
- **Status:** Completed
- **Verification notes (2026-12-18):** Confirmed dependencies FE-005 through FE-011 are Completed. Audited key frontend pages (dashboard, schedule, glossary, planner, settings, chat) for responsive layout, keyboard access, landmarks, labels, and visible states using the existing Node + CDP browser smoke harness (no new dependencies). Smallest safe spec-consistent resolution: UI-001 light-theme `--success` (`#16A34A`) and `--warning` (`#D97706`) did not meet WCAG AA contrast for normal text on light surfaces/backgrounds required by UI-095; darkened to `#15803d` / `#b45309` (measured ~5.02:1 on white, ~4.72:1 on `#f7f8fa`) while preserving semantic hue. Fixed broken close/dismiss glyphs in `Dialog`/`Toast` (`\u00D7`) and a mojibake timestamp separator in chat message metadata (`\u00B7`); icon-only controls remain aria-labelled. Acceptance evidence: (1) No horizontal overflow at 320px ? browser smoke asserts `scrollWidth - innerWidth <= 1` at 320x780 for `/dashboard`, `/schedule`, `/glossary`, `/planner`, `/settings`, `/chat` (also checked 768x1024 and 1280x900). (2) All interactive controls keyboard reachable ? browser smoke focuses every visible enabled focusable control on each key page and asserts it receives focus (`total > 0`, no unreachable controls). (3) Automated accessibility checks show no critical violations on key pages ? browser smoke runs an automated DOM a11y audit on each key page (html `lang`, exactly one `main`, header/banner + navigation landmarks present, no missing accessible name on visible controls, no `tabindex>0`, images have `alt`) and asserts zero issues. Existing global focus ring (`:focus-visible`) and reduced-motion handling (`prefers-reduced-motion: reduce`) were verified present; form controls keep label/hint/error/`aria-describedby` wiring. Checks: `npm test` (frontend) => 69 passed; `npm run lint` => no warnings/errors; `npm run build` => PASS (11 static routes); `npm run test:e2e` => 1 passed (dashboard + schedule + glossary + planner + settings + chat smoke with responsive/a11y audits); `npm run check:encoding` => no BOM; full backend `pytest -q` => 168 passed.
- **Follow-up:** Cross-browser manual UAT on target browsers remains an owner action (Safari/Firefox/mobile browsers if in scope); automated verification used the available local Edge/Chrome CDP harness and lightweight DOM a11y audit only.
- **Traceability:** UI-090, UI-095, NFR-003, NFR-004, NFR-005, NFR-006

## FE-013 — Frontend Testing & E2E
- **Title:** Component, integration, and E2E verification
- **Description:** Add frontend tests for critical components and user journeys.
- **Objective:** Ensure frontend reliability before release.
- **Requirements:** Component tests (chat, planner, schedule, glossary, states); API integration via mocks; E2E flows (chat send/stream, generate plan, search glossary, view schedule); accessibility checks; performance smoke (build size/basic load).
- **Implementation guidance:** Use Vitest/Testing Library and Playwright (or closest approved equivalents).
- **Files likely affected:** `frontend/tests/**`, test configs.
- **Dependencies:** FE-012
- **Acceptance criteria:**
  - `npm test`, lint, and build pass.
  - E2E core flows pass against local backend.
  - Critical a11y checks pass.
- **Definition of Done:** Test results documented; status updated.
- **Priority:** High
- **Status:** Completed
- **Verification notes (2026-12-18):** Completed the FE-013 test matrix with no new dependencies. Existing component/contract/API-mock tests cover chat, planner, schedule, glossary, dashboard, settings, states, and API client behavior (`npm test` => 69 pass/0 fail). Added a local-backend E2E lane (`frontend/tests/e2e/local-backend.test.mjs`) that runs the real FastAPI app via `api.app.create_app` with a deterministic stub agent and isolated SQLite DB (`frontend/tests/e2e/backend_server.py`); no provider calls, secrets, or external network. It drives a locally built Next production server pointed at that backend and verifies core flows: dashboard basic load with real course data, schedule view, glossary search, planner generation, and chat send/stream from `/chat/stream`; critical DOM a11y audits (lang/main/nav/header landmarks, accessible names, alt text, tabindex) and 320px horizontal-overflow smoke run on the key pages. Added `frontend/scripts/check-build-size.mjs` to assert required route manifests and a conservative shared-JS budget (449.2 KB measured vs 700 KB budget). `npm run test:e2e` => build PASS, build-size smoke PASS, 2 E2E tests PASS/0 fail (mock-API browser smoke plus local-backend lane; serialized with `--test-concurrency=1` because both lanes use localhost:8000). `npm run check:encoding` => PASS (no BOM); `npm run lint` => PASS; backend `pytest -q` => 168 passed. Note: FE-013 uses the approved closest equivalents already in the repo (Node built-in test runner, `react-dom/server`, CDP browser harness) rather than adding Vitest/Playwright packages; real local-backend E2E is covered by the new FastAPI-backed lane. Cross-browser manual UAT on target browsers remains a human-only owner action.
- **Traceability:** TEST-005, TEST-006, TEST-007, TEST-008, NFR-005, NFR-007

---

# Phase 3 — Future Enhancements (not scheduled)

- **FUT-001:** User authentication and ownership.
- **FUT-002:** Cloud database migration behind repositories.
- **FUT-003:** File upload/RAG over course materials.
- **FUT-004:** Reminders/notifications.
- **FUT-005:** Calendar/LMS integrations.
- **FUT-006:** Multi-agent workflows and tool approvals for consequential actions.

---

## Traceability Summary (quick check)
- Every requirement ID defined in `spec.md` maps to at least one IMP or FE task.
- Phase 1 must complete before Phase 2.
- All 26 implementation tasks include acceptance criteria and DoD.
- Recommended first task: **IMP-001**.
