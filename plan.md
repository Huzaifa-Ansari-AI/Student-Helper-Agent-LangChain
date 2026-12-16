# plan.md — Student Helper Agent Development Plan

## 1. Document Purpose
This file defines HOW the project will be developed. It translates `spec.md` requirements into architecture decisions, phases, sequencing, milestones, risks, and implementation strategy.

**Critical rule:** Phase 1 (Project Improvements) must be completed and verified before Phase 2 (Frontend Development) begins.

---

## 2. Development Strategy
- Start from the existing CLI prototype; do not rewrite everything at once.
- Stabilize and structure the backend/agent first (Phase 1).
- Add a Python API layer so the future web app has stable contracts.
- Then build the frontend (Phase 2) against real APIs.
- Use small, atomic tasks with clear acceptance criteria.
- Preserve the existing CLI for local smoke tests until an explicit replacement task.

---

## 3. Existing Architecture Assessment

### 3.1 Current Flow
1. `main.py` starts an input loop.
2. `build_agent()` in `agent.py` creates a LangChain agent using `get_model()` from `config/settings.py`.
3. Agent registers `course_schedule`, `define_term`, and `study_hours` from `tools/student_tools.py`.
4. A hardcoded thread_id (`student-1`) is used with an `InMemorySaver`.
5. The last message content is printed.
6. `schema.py` separately defines a `StudyPlan` model but also runs demo code at import.

### 3.2 Current Stack (Verified)
- Python 3.14 (local `.venv`)
- LangChain 1.7.x, LangChain Core 1.9.x, LangGraph 1.3.x
- langchain-google-genai 4.6.x, google-genai 3.9.x
- Pydantic 2.x, python-dotenv
- `requirement.txt` is empty

### 3.3 Key Issues to Resolve
- Secret exposure risk in local `.env`; no `.env.example`.
- No reproducible dependency manifest.
- Business logic/data mixed with tools.
- `schema.py` is not import-safe.
- Duplicate/inconsistent prompts.
- No guardrails, no tool-result schema discipline, no error taxonomy.
- Memory is in-memory only and not session-manageable.
- No API, no tests, no observability.

---

## 4. Target Architecture

### 4.1 Layer Diagram
```text
Frontend (Next.js, Phase 2)
  -> HTTP/SSE API client
Backend API (FastAPI)
  -> request validation (Pydantic)
  -> session/message services
  -> agent runtime (LangChain/LangGraph)
        -> system prompt + guardrails
        -> validated tools
              -> services/repositories
  -> persistence (SQLite)
  -> observability (structured logs, optional LangSmith)
```

### 4.2 Module Boundaries
- `student_helper/config/`: settings, env loading, logging config.
- `student_helper/domain/`: Pydantic models/schemas.
- `student_helper/services/`: business rules (schedule lookup, glossary, planning).
- `student_helper/tools/`: thin LangChain tool adapters around services.
- `student_helper/agent/`: prompt, guardrails, agent builder, runtime events.
- `student_helper/persistence/`: DB connection, repositories.
- `student_helper/api/`: FastAPI app, routers, dependencies, error handlers.
- `student_helper/main.py`: thin CLI launcher.
- `frontend/`: Next.js app (Phase 2).

### 4.3 Principles
- Tools call services; services never depend on tools.
- API depends on services/agent runtime; agent runtime depends on tools/services/domain.
- Frontend depends only on HTTP API contracts.
- No layer imports upward.

---

## 5. Technology Decisions & Justification

### 5.1 Backend
| Decision | Justification |
|---|---|
| Keep Python + LangChain/LangGraph | Already in use; preserves existing code/investment. |
| Add FastAPI | Lightweight, typed, ideal for JSON/SSE APIs and frontend integration. |
| Pydantic for schemas | Already installed; aligns with LangChain structured outputs. |
| SQLite for v1 persistence | Zero external service, fits local/small-scale product; repository abstraction allows later swap. |
| pytest | Standard Python testing; supports unit/integration/API tests. |

### 5.2 Frontend
| Decision | Justification |
|---|---|
| Next.js + React + TypeScript | Production-grade web app, strong DX, routing, scalability. |
| Tailwind CSS | Fast, consistent styling with design tokens. |
| shadcn/ui + Lucide | High-quality accessible primitives and consistent iconography. |
| Avoid heavy animation libs by default | Product needs subtle, purposeful motion only; CSS transitions are sufficient. |
| No Streamlit | Streamlit is useful for data demos but limiting for premium multi-page UX, precise design systems, and chat interactions. Migration is justified here; retain Python CLI as dev tool. |

### 5.3 Dependencies
- Replace empty `requirement.txt` with a pinned manifest (or `pyproject.toml`) in Phase 1.
- Add frontend `package.json` in Phase 2 with pinned versions.
- Add `.env.example` and improved `.gitignore`.

---

## 6. Phase Sequencing

```text
Phase 0: Analysis & Spec (this documentation)  [COMPLETE when docs created]
   |
   v
Phase 1: Project Improvements (backend/agent/security/tests/API readiness)
   |  - Must be completed & verified
   v
Phase 2: Frontend Development (UI/UX + integration)
```

**Gate rule:** Do not start FE tasks until all Phase 1 Critical/High tasks are `Completed` and Phase 1 exit criteria are verified.

---

## 7. Phase 1 — Project Improvements

### 7.1 Objective
Make the backend reliable, secure, testable, and API-ready without implementing the web frontend.

### 7.2 Workstreams
1. Repo hygiene & dependency baseline.
2. Configuration, secrets, and safe logging.
3. Domain schemas and service layer.
4. Tool refactor with validation and structured results.
5. Prompt/guardrail/runtime controls.
6. Memory and session persistence.
7. FastAPI application and endpoints.
8. Testing suite and quality gates.
9. Observability foundation.

### 7.3 Implementation Order (summary; details in `task.md`)
1. IMP-001 Repo hygiene / env example / dependency manifest.
2. IMP-002 Config + safe logging + model provider wrapper.
3. IMP-003 Domain schemas + import-safe refactor of `schema.py`.
4. IMP-004 Data seed/repository layer for schedules/glossary.
5. IMP-005 Services + validated tool refactor/expansion.
6. IMP-006 Prompt system + guardrails.
7. IMP-007 Agent runtime limits + structured errors + tool events.
8. IMP-008 Session/message persistence and memory scoping.
9. IMP-009 FastAPI app + health + chat/session endpoints.
10. IMP-010 Streaming chat endpoint.
11. IMP-011 Data endpoints (courses/glossary/study plans).
12. IMP-012 Test suite + CI-ready quality commands.
13. IMP-013 Observability hooks and documentation updates.

### 7.4 Phase 1 Deliverables
- Secure, reproducible Python project setup.
- Modular agent/tool/service/persistence structure.
- Working API with chat (stream + non-stream), sessions, courses, glossary, study plans.
- Pytest suite passing.
- Clear README/setup instructions.
- Phase 1 verification checklist completed.

### 7.5 Phase 1 Exit Criteria
- All Critical/High IMP tasks marked Completed in `task.md`.
- No secrets in tracked files/docs; key rotation flagged as owner action.
- `pytest` passes.
- API smoke tests pass.
- Agent guardrails verified with tests.
- Frontend integration contracts stable.

---

## 8. Phase 2 — Frontend Development

### 8.1 Objective
Build a polished, student-focused web application that uses real backend APIs and delivers a premium educational SaaS experience.

### 8.2 Implementation Order (summary; details in `task.md`)
1. FE-001 Frontend foundation (Next.js, TS, Tailwind, design tokens).
2. FE-002 App shell, navigation, header, theme.
3. FE-003 API client + shared state/query layer.
4. FE-004 UI primitives (buttons, cards, inputs, dialogs, states).
5. FE-005 Chat interface core (sessions + messages + composer).
6. FE-006 Streaming/status UX + message actions.
7. FE-007 Dashboard page.
8. FE-008 Schedule page.
9. FE-009 Glossary page.
10. FE-010 Study planner page.
11. FE-011 Settings page.
12. FE-012 Responsive/accessibility polish.
13. FE-013 Frontend tests + E2E.

### 8.3 Page Specifications (Implementation-Level)

#### Dashboard
- Grid: welcome row, quick actions (4 cards), two-column lower area (upcoming classes, recent conversations).
- Data: courses/sessions/plan counts from API.
- States: skeleton while loading; empty cards with CTA buttons.

#### Chat
- Layout: session rail (240–280px), thread area, sticky composer.
- Message bubbles: assistant left with subtle surface; user right with primary-tinted surface.
- Status: "Thinking", tool chips, token/latency metadata only if configured (non-sensitive).
- Interactions: send, regenerate last assistant, copy, new chat, switch/delete session with confirm.

#### Schedule
- Course cards with course name, days/time, optional notes; search field; weekly list/grid.
- Data from `/api/v1/courses`.

#### Glossary
- Search input; term cards; detail panel; related terms chips.
- Data from `/api/v1/glossary?q=`.

#### Study Planner
- Topic chips input; hours control; generate button; structured plan card.
- Calls `/api/v1/study-plans/generate`.
- Validation inline; loading skeleton; error retry.

#### Settings
- Theme segmented control; toggles; clear local data with confirm. No secrets.

### 8.4 Visual & Interaction Rules
- Use design tokens from `spec.md` section 12.2.
- Transitions 150–220ms; no decorative overload.
- Consistent iconography (Lucide).
- All buttons/inputs/components include loading/disabled/error states.
- Mobile: sidebar becomes drawer; cards stack; no horizontal overflow.

### 8.5 Phase 2 Exit Criteria
- All FE Critical/High tasks Completed.
- Build passes; tests pass; key E2E flows verified.
- All pages use backend data (no fake/hardcoded responses).
- Responsive and accessibility checks pass.

---

## 9. Integration Strategy
- Start frontend against local backend (`http://localhost:8000`).
- Use typed API client with generated/shared TypeScript types (manual mirror acceptable initially).
- Chat uses SSE stream endpoint; fallback to POST `/chat` if stream unsupported.
- API errors rendered via shared error envelope component/toast.
- Sessions created lazily on first chat message or explicit new-chat action.
- All UI data fetch states handled.

---

## 10. Testing Strategy

### 10.1 Pyramid
- Many unit tests (tools/services/schemas/config).
- API integration tests (FastAPI TestClient).
- Agent tests with mocked provider.
- Frontend component tests.
- E2E tests for critical user journeys.

### 10.2 Commands (target)
- Python: `pytest`, `pytest tests/unit`, `pytest tests/integration`
- Frontend: `npm test`, `npm run lint`, `npm run build`, `npx playwright test`

### 10.3 Quality Gates
- A task cannot be Completed without relevant tests/checks passing.
- Add regression test for each fixed bug when practical.

---

## 11. Milestones
- **M0 — Spec complete:** four docs created and cross-checked.
- **M1 — Safe foundation:** deps/config/logging/schemas/repositories done.
- **M2 — Reliable agent:** guardrails/runtime/tools/memory done.
- **M3 — API ready:** endpoints + tests pass.
- **M4 — Frontend shell:** app shell/nav/theme + API client.
- **M5 — Core UX:** chat + planner + data pages.
- **M6 — Production polish:** responsive/a11y/tests/E2E.

---

## 12. Risks & Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Exposed API key | High | Rotate key; add `.env.example`; secret scanning; docs never include values. |
| Agent hallucination | High | Tool grounding; structured outputs; unavailable-info policy; tests. |
| Prompt injection | High | Instruction hierarchy; untrusted-content handling; guardrail tests. |
| Runaway tool loops/cost | Medium | Step/tool/timeout limits; bounded retries. |
| Dependency drift | Medium | Pin versions; lockfile; reproducible setup docs. |
| Frontend/backend contract mismatch | Medium | API schemas/tests; typed client; integration smoke. |
| Scope creep | Medium | Strict task IDs; no unrelated changes; new tasks recorded instead. |
| Windows/Node setup issues | Low | Document Windows-friendly commands; verify local build. |

---

## 13. Deployment Considerations (future-oriented)
- Backend: Uvicorn app; environment-based config; CORS allowlist; health endpoint.
- Frontend: Next.js build with API base URL env var.
- Secrets: environment injection only; no key in frontend bundle.
- Persistence: SQLite file path configurable via env; backup before schema migrations.
- Tracing: optional LangSmith env flags; default off.

---

## 14. Future Enhancements (post-v1)
- Multi-user auth and ownership.
- Cloud database migration behind repositories.
- RAG/file uploads for course materials.
- Reminders/notifications.
- Calendar/LMS integrations.
- Multi-agent planning workflows.
