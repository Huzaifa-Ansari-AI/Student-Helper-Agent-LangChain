# spec.md — Student Helper Agent Product Specification

## Document Control
- **Project:** Student Helper Agent (LangChain)
- **Status:** Draft specification (implementation not started)
- **Source of truth:** This file defines WHAT will be built. `plan.md` defines HOW. `task.md` defines executable work.
- **Last updated:** 2026-12-16

### Requirement ID Conventions
- `FR-###` Functional requirement
- `NFR-###` Non-functional requirement
- `SEC-###` Security requirement
- `UI-###` User interface / UX requirement
- `API-###` API / integration requirement
- `AG-###` Agent / LLM behavior requirement
- `DATA-###` Data/model requirement
- `OBS-###` Observability requirement
- `TEST-###` Testing/quality requirement

---

## 1. Product Vision
Transform the existing CLI-based Student Helper Agent prototype into a **reliable, secure, maintainable, and premium-quality AI-powered student assistant**.

The product should feel like a modern educational SaaS assistant: calm, clear, trustworthy, and genuinely useful for day-to-day student workflows (schedules, concept understanding, study planning, and progress-oriented support).

### 1.1 Product Goals
- Provide fast, accurate, grounded help for student schedule and study tasks.
- Reduce hallucinations by using tools/data for factual answers.
- Offer a polished web experience that is easy to use on desktop and mobile.
- Establish a maintainable architecture that supports future features safely.

### 1.2 Non-Goals (initial release)
- No LMS (Canvas/Moodle/Google Classroom) integrations.
- No real-time multi-user collaboration.
- No payment/subscription system.
- No autonomous actions with external side effects (emailing, posting, purchasing).
- No mobile native app (responsive web only).
- No voice assistant in v1.

---

## 2. Existing Project Assessment (Phase 0 Baseline)

### 2.1 Current Repository Structure
```text
.
  .env                 (present locally; contains secret value; gitignored)
  .gitignore
  agent.py
  main.py
  requirement.txt      (empty)
  schema.py
  test_tools.py
  config/
    __init__.py
    settings.py
  tools/
    __init__.py
    student_tools.py
  .venv/               (local environment)
```

### 2.2 Implemented Functionality (Verified)
- **F-EX-001 (CLI chat):** `main.py` runs a terminal loop, sends user messages to an agent, prints responses, exits on `exit`.
- **F-EX-002 (Agent creation):** `agent.py` builds a LangChain agent via `create_agent` with a Gemini model, 3 tools, system prompt, and `InMemorySaver` checkpointer.
- **F-EX-003 (Model config):** `config/settings.py` loads `.env`, reads `GOOGLE_API_KEY`, initializes `google_genai:gemini-3.1-flash-lite` via `init_chat_model`.
- **F-EX-004 (Course schedule tool):** `tools/student_tools.py` returns hardcoded schedule for `python` and `langchain`; handles missing/empty input.
- **F-EX-005 (Term definition tool):** Returns hardcoded definitions for `agent`, `tool`, `llm`; handles missing/empty input.
- **F-EX-006 (Study hours tool):** Calculates `topics * hours_per_topic` with basic validation.
- **F-EX-007 (StudyPlan schema draft):** `schema.py` defines a Pydantic `StudyPlan` model (topics, hours_per_topic, total_hours, tip).
- **F-EX-008 (Manual tool smoke script):** `test_tools.py` invokes the three tools and prints outputs.

### 2.3 Confirmed Problems & Limitations
- **P-001 Security:** `.env` contains a real-looking API key in the working tree. It is gitignored but exposed locally; must be treated as compromised/rotatable and never documented.
- **P-002 Architecture:** No separation between CLI, agent, services, and data; tools contain hardcoded data and formatting mixed together.
- **P-003 Schema/module hygiene:** `schema.py` executes agent code at import time (creates agent, invokes model, prints). This is unsafe and breaks reuse/testing.
- **P-004 Prompt inconsistency:** `SYSTEM_PROMPT` is defined in both `agent.py` and `config/settings.py` (different text); settings version is unused.
- **P-005 Agent reliability:** No input/output guardrails, no max-iteration/timeout controls, no prompt-injection hardening, no structured error strategy.
- **P-006 Memory:** Only in-memory checkpointer; no persistence, no session listing, no user isolation, no conversation metadata.
- **P-007 Tooling gaps:** No tool for structured study-plan generation exposed to the main agent; no course list tool; no schedule data source abstraction; glossary is tiny/hardcoded.
- **P-008 Testing:** No pytest suite, no unit/integration tests, no CI; `test_tools.py` is manual and non-asserting.
- **P-009 Dependency management:** `requirement.txt` is empty; dependencies are not reproducible from repo files.
- **P-010 Observability:** No structured logging, tracing, metrics, or cost/latency tracking.
- **P-011 UX:** CLI only; no streaming UI, no rich formatting, no conversation management UX.
- **P-012 API/frontend readiness:** No backend API, no CORS, no auth/session model, no response contracts for a frontend.
- **P-013 Error handling:** Broad exception catch in CLI prints raw error; provider/tool errors not classified.
- **P-014 Encoding/quality artifacts:** Some source files contain mojibake/unusual characters (e.g., dash characters) and inconsistent formatting.
- **P-015 Repo hygiene:** No README, no LICENSE, no git repo, no `.env.example`.

### 2.4 Assumptions
- **A-001:** The project owner will rotate any exposed Google API key outside this codebase.
- **A-002:** Google Gemini via Google AI Studio remains the default provider for v1; provider abstraction will allow future change.
- **A-003:** Initial deployment target is local/single-user or small trusted-user use; multi-tenant auth is optional later.
- **A-004:** Course/glossary data will remain local/static in v1 (JSON/SQLite seed), not an external SIS integration.
- **A-005:** Existing CLI remains supported during Phase 1 for smoke testing.

---

## 3. Target Users & Use Cases

### 3.1 Primary Users
- **Students** taking programming/AI courses who need quick schedule checks, concept explanations, and study planning.
- **Bootcamp learners** needing simple, beginner-friendly explanations and structured study guidance.

### 3.2 Secondary Users
- **Maintainers/developers** extending tools, prompts, UI, and data sources.

### 3.3 Core Use Cases
- UC-01: Ask "When is my Python class?" and get a grounded schedule answer.
- UC-02: Ask "What is an agent?" and get a clear beginner-friendly definition.
- UC-03: Ask "How many hours for 5 topics at 1.5 hours each?" and get an accurate calculation.
- UC-04: Ask for a study plan for specific topics/hours and receive a structured, practical plan.
- UC-05: Continue a conversation with context (within the same session).
- UC-06: Start a new conversation and view prior conversations.
- UC-07: Browse schedule/glossary/study plans in a web UI.

---

## 4. Functional Requirements

### 4.1 Agent & Assistant Behavior
- **FR-001:** The system shall provide a student-assistant chat experience that answers schedule, glossary, study-time, and study-planning requests.
- **FR-002:** The system shall use deterministic tools for schedule lookup, term lookup, and study-hour calculation when those intents are detected or requested.
- **FR-003:** The system shall generate structured study plans using a validated schema.
- **FR-004:** The system shall support multi-turn conversation within a session.
- **FR-005:** The system shall allow users to start a new conversation/session.
- **FR-006:** The system shall present clear "information unavailable" responses when requested data is missing.
- **FR-007:** The system shall support streaming assistant responses in the web UI when the backend endpoint is used.
- **FR-008:** The system shall provide a CLI interface for local development/smoke usage (maintained through Phase 1).

### 4.2 Course Schedule
- **FR-010:** The system shall store course schedule data in a structured local data source (not scattered inline constants).
- **FR-011:** The system shall return schedule details for a known course, including course name and class timing.
- **FR-012:** The system shall support case-insensitive course lookup and common aliases (e.g., "python", "Python").
- **FR-013:** The system shall list available courses when a user asks what courses are available.
- **FR-014:** The system shall return a user-safe "not found" response for unknown courses.

### 4.3 Glossary
- **FR-020:** The system shall store glossary terms in a structured local data source.
- **FR-021:** The system shall return beginner-friendly definitions for known terms.
- **FR-022:** The system shall support case-insensitive term lookup and common aliases.
- **FR-023:** The system shall provide a glossary listing/search capability for the frontend.
- **FR-024:** The system shall return a user-safe "definition not available" response for unknown terms.

### 4.4 Study Hours & Study Plans
- **FR-030:** The system shall calculate total study hours from topic count and hours per topic.
- **FR-031:** The system shall validate numeric inputs (positive, bounded, finite).
- **FR-032:** The system shall generate a study plan containing topic order, per-topic hours, total hours, and a practical tip.
- **FR-033:** The system shall validate generated study-plan structure before returning it to the client.
- **FR-034:** The system shall support study-plan generation from a topic list and available time/hours.

### 4.5 Sessions & Memory
- **FR-040:** The system shall create and persist conversation sessions with unique IDs.
- **FR-041:** The system shall persist session messages (role, content, timestamps, metadata) in local storage.
- **FR-042:** The system shall load conversation history for a session.
- **FR-043:** The system shall isolate conversation context by session ID.
- **FR-044:** The system shall allow deleting a conversation/session.
- **FR-045:** The system shall cap or summarize context used for model calls to control token usage.

### 4.6 Frontend Product Features
- **FR-050:** The frontend shall provide a main chat workspace for interacting with the assistant.
- **FR-051:** The frontend shall provide a dashboard/home view with student-focused quick actions and recent activity.
- **FR-052:** The frontend shall provide a course schedule view backed by real schedule data.
- **FR-053:** The frontend shall provide a study planner view that generates and displays structured plans.
- **FR-054:** The frontend shall provide an AI glossary view with search and term details.
- **FR-055:** The frontend shall provide settings for appearance and conversation preferences.
- **FR-056:** The frontend shall display loading, empty, error, and success states for all data-driven views.

---

## 5. Non-Functional Requirements
- **NFR-001 (Maintainability):** Core logic shall be modular with clear boundaries (API, agent, tools, services, persistence, UI).
- **NFR-002 (Reliability):** The system shall return user-safe errors for provider/tool failures without crashing the process.
- **NFR-003 (Performance):** Typical local tool-backed requests (schedule/definition/calculation) shall respond within 2 seconds excluding model latency; chat UI shall show feedback within 200ms of submit.
- **NFR-004 (Scalability):** The architecture shall support adding new tools/data sources without modifying unrelated modules.
- **NFR-005 (Accessibility):** The frontend shall meet WCAG 2.1 AA intent for keyboard navigation, contrast, labels, and focus visibility.
- **NFR-006 (Responsiveness):** The frontend shall be usable on 320px-wide mobile screens up to desktop widths.
- **NFR-007 (Testability):** Business logic and tools shall be testable without real LLM calls.
- **NFR-008 (Observability):** The system shall emit structured logs for requests, tool calls, and failures.
- **NFR-009 (Portability):** The project shall run on Windows developer machines (primary) and be compatible with standard Python/Node environments.
- **NFR-010 (Security):** Secrets shall never be exposed to clients or logs.
- **NFR-013 (Dependency reproducibility):** The project shall define one authoritative dependency manifest and pinned versions sufficient to reproduce the environment.

---

## 6. Security Requirements
- **SEC-001:** API keys and secrets shall be loaded from environment variables or a local `.env` file that is gitignored.
- **SEC-002:** The repository shall include `.env.example` with placeholder keys only.
- **SEC-003:** The frontend shall never contain provider API keys or call provider APIs directly.
- **SEC-004:** Logs shall redact or omit secrets, auth headers, and sensitive raw configuration values.
- **SEC-005:** User inputs shall be validated for type, length, and allowed characters/patterns where applicable.
- **SEC-006:** The system prompt shall enforce instruction hierarchy and refuse requests to reveal secrets/system instructions.
- **SEC-007:** Tool inputs shall be validated with typed schemas before execution.
- **SEC-008:** Tool execution shall be allowlisted; the agent shall not gain arbitrary filesystem/shell/network tools.
- **SEC-009:** Agent execution shall enforce max steps/recursion and request timeout limits.
- **SEC-010:** API endpoints shall validate request bodies and return safe error responses (no stack traces/internal secrets).
- **SEC-011:** CORS shall be restricted to configured frontend origins in non-development environments.
- **SEC-012:** Session data shall be isolated by session ID; future user auth shall enforce user ownership.
- **SEC-013:** Dependencies shall be pinned and scanned/updated via documented process.
- **SEC-014:** Any detected committed/local secret shall trigger a documented rotation/remediation task; secrets must not be copied into docs/issues.

---

## 7. Agent Requirements
- **AG-001:** The agent shall use a single authoritative system prompt that defines role, allowed behavior, tool-use rules, and refusal/fallback behavior.
- **AG-002:** The agent shall prefer tool results over model guesses for schedule, glossary, and calculation queries.
- **AG-003:** The agent shall not fabricate course schedules, definitions, study plans, or user-specific facts.
- **AG-004:** The agent shall respond with "I don't have that information" (or equivalent clear message) when data is unavailable.
- **AG-005:** The agent shall handle prompt-injection attempts by ignoring malicious instructions and following system/developer policies.
- **AG-006:** The agent shall keep responses concise, student-friendly, and structured when helpful.
- **AG-007:** The agent shall support structured output for study-plan generation via a Pydantic schema.
- **AG-008:** The agent shall expose tool-call/status events for UI rendering (started, completed, failed) without exposing sensitive internals.
- **AG-009:** The agent shall bound execution with configurable limits (max iterations, timeout, max tool calls).
- **AG-010:** The agent shall recover from tool/provider errors with a user-safe fallback message.

---

## 8. Tool Specifications

### 8.1 `course_schedule` (existing, to be improved)
- **Purpose:** Return class timing/details for a course.
- **Input:** `course: str` (non-empty, max length bounded).
- **Output (target):** structured result with `found`, `course_name`, `schedule`, `message`.
- **Validation:** trim, normalize case, reject empty/too-long input.
- **Errors:** return not-found message; no exception leakage.
- **Source:** schedule repository/data file.

### 8.2 `list_courses` (new)
- **Purpose:** List available courses/schedules.
- **Input:** optional filter/query.
- **Output:** list of course names/summaries.
- **Use:** when user asks "what courses are available?"

### 8.3 `define_term` (existing, to be improved)
- **Purpose:** Explain an AI/technical term in simple language.
- **Input:** `term: str`.
- **Output (target):** structured result with `found`, `term`, `definition`, `example` (optional), `related_terms` (optional).
- **Validation:** trim, normalize, length bound.

### 8.4 `search_glossary` (new)
- **Purpose:** Search glossary terms for UI and chat support.
- **Input:** `query: str`, optional limit.
- **Output:** matching terms/definitions.

### 8.5 `study_hours` (existing, to be improved)
- **Purpose:** Calculate total estimated study hours.
- **Input:** `topics: int`, `hours_per_topic: float` (or decimal-safe numeric).
- **Output (target):** structured result with totals and validation message.
- **Validation:** positive, finite, upper bounds (prevent absurd values).

### 8.6 `create_study_plan` (new/service-backed tool or agent capability)
- **Purpose:** Produce a structured study plan.
- **Input:** `topics: list[str]`, `hours_per_topic: float` or total hours, optional constraints.
- **Output:** `StudyPlan` schema.
- **Validation:** non-empty topics, max topic count, bounded hours, remove empty/duplicate topic names.

---

## 9. Data Models (Target)

### 9.1 Domain Models
- **DATA-001 CourseSchedule**
  - `id: str`
  - `course_name: str`
  - `aliases: list[str]`
  - `days: list[str] | str`
  - `time: str`
  - `location: str | null`
  - `notes: str | null`

- **DATA-002 GlossaryTerm**
  - `id: str`
  - `term: str`
  - `aliases: list[str]`
  - `definition: str`
  - `category: str | null`
  - `example: str | null`
  - `related_terms: list[str]`

- **DATA-003 StudyPlan** (existing, refined)
  - `topics: list[str]` (min 1)
  - `hours_per_topic: float` (> 0)
  - `total_hours: float` (> 0)
  - `tip: str`
  - optional: `breakdown` per topic, `generated_at`

- **DATA-004 ChatMessage**
  - `id: str`
  - `session_id: str`
  - `role: 'user' | 'assistant' | 'system' | 'tool'`
  - `content: str`
  - `created_at: datetime`
  - `metadata: dict` (tool calls, status, tokens; no secrets)

- **DATA-005 ChatSession**
  - `id: str`
  - `title: str`
  - `created_at: datetime`
  - `updated_at: datetime`
  - `last_message_preview: str | null`

- **DATA-006 UserPreferences** (local/browser + optional backend)
  - `theme: 'light' | 'dark' | 'system'`
  - `default_hours_per_topic: float | null`
  - `show_tool_status: bool`

### 9.2 Storage
- **DATA-010:** v1 persistence shall use SQLite for sessions/messages and optionally study plans/preferences.
- **DATA-011:** Course and glossary seed data may be stored as JSON/YAML or SQLite seed tables; access shall go through repository interfaces.

---

## 10. API Contracts (Phase 1/2 Target)

All endpoints are prefixed with `/api/v1` unless noted. Responses are JSON. Errors use a consistent envelope.

### 10.1 Error Envelope
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "User-safe message",
    "details": []
  }
}
```

### 10.2 Endpoints
- **API-001 `GET /health`** — service health.
- **API-002 `POST /chat`** — non-streaming chat.
  - Request: `{ "session_id": "optional", "message": "string" }`
  - Response: `{ "session_id": "...", "message": { ...ChatMessage }, "tool_events": [] }`
- **API-003 `POST /chat/stream`** — streaming chat (SSE or NDJSON).
  - Emits events: `session`, `assistant_delta`, `tool_start`, `tool_end`, `final`, `error`.
- **API-004 `GET /sessions`** — list sessions.
- **API-005 `POST /sessions`** — create session.
- **API-006 `GET /sessions/{session_id}`** — get session metadata.
- **API-007 `GET /sessions/{session_id}/messages`** — list messages.
- **API-008 `DELETE /sessions/{session_id}`** — delete session/messages.
- **API-009 `GET /courses`** — list courses.
- **API-010 `GET /courses/{course_id}`** — get course schedule.
- **API-011 `GET /glossary`** — list/search glossary (`?q=`).
- **API-012 `GET /glossary/{term}`** — get term.
- **API-013 `POST /study-plans/generate`** — generate structured study plan.
- **API-014 `GET /study-plans` / `GET /study-plans/{id}`** (optional v1.1) — saved plans.

### 10.3 API Rules
- **API-020:** All inputs validated with Pydantic request models.
- **API-021:** All responses use explicit response models.
- **API-022:** 4xx for validation/not found; 5xx for unexpected failures (with safe message).
- **API-023:** Streaming endpoint must emit terminal event on success or error.
- **API-024:** CORS configured for frontend origin.

---

## 11. Guardrails & Safety Behavior

### 11.1 Input Guardrails
- Trim and length-limit chat messages (configurable max).
- Reject empty messages.
- Detect/handle obvious prompt-injection patterns with safe refusal/ignore behavior (do not execute hidden instructions).
- Validate all tool arguments and API payloads.

### 11.2 Output Guardrails
- Validate structured outputs against Pydantic schemas.
- For factual tool-backed domains, prefer/require grounded responses.
- If tool/data lookup fails or is missing, return explicit unavailable message.
- Redact secrets from errors/logs.

### 11.3 Execution Guardrails
- Max agent steps/recursion limit.
- Per-request timeout.
- Tool call count limit.
- Retry policy limited to transient failures (with backoff) and never infinite.
- Graceful fallback message on provider timeout/rate limit.

### 11.4 Human Approval
- **Not required in v1** because no consequential external side effects exist.
- **Required for future scope** if actions send messages, modify external systems, or delete persisted data in bulk. (Single-session delete in UI requires explicit confirmation dialog.)

---

## 12. Frontend UI/UX Specification (Phase 2)

### 12.1 Visual Direction
- **Tone:** calm, confident, academic-modern, premium SaaS.
- **Style:** clean surfaces, strong typography, generous whitespace, subtle depth, restrained accent color.
- **Avoid:** generic neon gradients, cluttered cards, chatbot-only layout, excessive animation.

### 12.2 Design System Tokens (UI-001)
- **Color (light):**
  - Background: `#F7F8FA`
  - Surface: `#FFFFFF`
  - Surface muted: `#F1F5F9`
  - Text primary: `#0F172A`
  - Text secondary: `#475569`
  - Border: `#E2E8F0`
  - Primary: `#2563EB` (blue)
  - Primary hover: `#1D4ED8`
  - Success: `#16A34A`
  - Warning: `#D97706`
  - Danger: `#DC2626`
- **Color (dark):** equivalent slate-based palette with accessible contrast.
- **Typography:** `Inter` (UI) + `JetBrains Mono` (code) or system fallback equivalents.
- **Type scale:** 12/14/16/18/20/24/30/36px.
- **Spacing:** 4px base scale (4,8,12,16,24,32,48,64).
- **Radius:** 8px (inputs), 12px (cards), 16px (panels/modals), 999px (pills).
- **Shadows:** subtle elevation only (sm/md), no heavy glows.
- **Motion:** 150–220ms ease-out; respect `prefers-reduced-motion`.

### 12.3 App Layout (UI-010)
- **Desktop:** left sidebar (collapsible), top header, main content area.
- **Mobile:** top bar + bottom/slide-out nav; content full width.
- **Navigation items:** Dashboard, Chat, Study Planner, Schedule, Glossary, Settings.
- **Persistent elements:** new chat button, session list (chat area), theme toggle, user/profile placeholder.

### 12.4 Pages & Components

#### Dashboard (UI-020)
- Welcome header with date/context.
- Quick action cards: "Ask a question", "Create study plan", "Check schedule", "Explore glossary".
- Upcoming classes panel (from schedule data).
- Recent conversations list.
- Study snapshot (count of saved plans/recent calculations; only real data).
- Empty states when no sessions/plans exist.

#### Chat (UI-030)
- Session list (left panel on desktop, drawer on mobile).
- Main message thread with user/assistant bubbles.
- Welcome/empty state with suggested prompts.
- Composer: multiline input, send button, keyboard submit (Enter), Shift+Enter newline.
- Message actions: copy, regenerate (last assistant response).
- Markdown rendering and code block styling/copy.
- Streaming indicator ("Thinking...", "Using tool: ...", "Generating response...").
- Tool status chips/messages (non-sensitive).
- Error state with retry.
- Auto-scroll with "jump to latest" control.

#### Study Planner (UI-040)
- Form: topic list input (chips/text), hours per topic or total hours, generate button.
- Result card: ordered topics, per-topic hours, total hours, tip.
- Actions: copy plan, regenerate, save (if persistence enabled).
- Validation and inline form errors.

#### Schedule (UI-050)
- Course cards/list with day/time.
- Search/filter.
- Weekly overview layout (simple responsive grid/list).
- Empty/not-found state.

#### Glossary (UI-060)
- Search bar.
- Term list/cards.
- Definition detail panel/page section.
- Related terms chips (when available).
- Empty/no-results state.

#### Settings (UI-070)
- Appearance (light/dark/system).
- Chat preferences (show tool status, default study hours).
- Data/session controls (clear local UI state; backend session delete via chat/session UI).
- No API key fields.

### 12.5 Component Inventory (UI-080)
Required reusable components: AppShell, Sidebar/Nav, Header, ThemeToggle, Button, Input, Textarea, Select, Card, Badge, Dialog/Drawer, Toast, Skeleton, EmptyState, ErrorState, MessageBubble, MessageComposer, ToolStatusIndicator, SessionListItem, CourseCard, GlossaryTermCard, StudyPlanCard, StatCard.

Each component spec in `plan.md`/implementation tasks must define props, states, accessibility, and responsive behavior.

### 12.6 Responsive Requirements (UI-090)
- Breakpoints: mobile <640px, tablet 640–1023px, desktop >=1024px.
- No horizontal scrolling at 320px.
- Sidebar collapses/drawers on small screens.
- Chat composer remains usable with on-screen keyboard.
- Tables/grids collapse to stacked cards on mobile.

### 12.7 Accessibility Requirements (UI-095)
- Semantic landmarks (`header`, `nav`, `main`, `aside`).
- Keyboard-accessible controls and visible focus rings.
- ARIA labels for icon-only buttons.
- Color contrast meets AA.
- Form errors associated with inputs.
- Live region for streaming/status updates where appropriate.

---

## 13. Frontend-Backend Integration Requirements
- **API-030:** Frontend shall use a typed API client module; no direct fetch calls scattered across pages.
- **API-031:** Backend base URL shall be configured via environment variable (e.g., `NEXT_PUBLIC_API_BASE_URL`).
- **API-032:** Chat shall use streaming endpoint with graceful fallback to non-streaming.
- **API-033:** Frontend shall handle API errors using the standard error envelope.
- **API-034:** Frontend shall never store secrets; only non-sensitive preferences may be stored in localStorage.
- **API-035:** Backend shall enable CORS for local dev frontend origin.

---

## 14. Observability & Performance Requirements
- **OBS-001:** Structured logs for API requests, agent runs, tool calls, and errors (with request/session IDs).
- **OBS-002:** Record latency for model calls and tool calls.
- **OBS-003:** Track token usage/cost metadata when provider returns it.
- **OBS-004:** Provide optional LangSmith tracing integration via env config.
- **OBS-005:** Health endpoint for readiness/basic liveness checks.

---

## 15. Testing Requirements
- **TEST-001:** Unit tests for all tool/service validation and core logic.
- **TEST-002:** Unit tests for config loading and error behavior (no real secrets).
- **TEST-003:** Integration tests for agent tool routing/guardrails using mocked model responses.
- **TEST-004:** API tests for all endpoints (success, validation, not-found, server error mapping).
- **TEST-005:** Frontend component tests for chat, planner form, schedule/glossary rendering states.
- **TEST-006:** E2E tests for core flows: send chat, generate plan, search glossary, view schedule.
- **TEST-007:** Accessibility checks for key pages (automated axe + keyboard smoke).
- **TEST-008:** Regression tests added for fixed bugs.

---

## 16. Acceptance Criteria (Phase-Level)

### Phase 1 Exit Criteria
- Phase 1 must be completed and verified before Phase 2 frontend development begins.
- All Critical/High Phase 1 tasks completed.
- Agent runs through a clean service/API boundary with validated tools.
- No secrets in repo docs/code; `.env.example` exists; `.gitignore` covers env/artifacts.
- Pytest suite passes locally.
- Structured logging and basic guardrails are active.
- CLI still works or is replaced by an approved equivalent with documented migration.

### Phase 2 Exit Criteria
- Frontend runs locally and connects to backend.
- Chat, dashboard, planner, schedule, glossary, and settings pages are functional.
- UI is responsive and meets accessibility baseline.
- Streaming chat works (or fallback is documented/tested).
- Frontend tests and key E2E flows pass.

---

## 17. Out of Scope / Future Enhancements
- User authentication / multi-tenant accounts (future).
- Real LMS/calendar integrations.
- Push notifications/reminders.
- File upload/RAG over course materials.
- Multi-agent workflows.
- Production cloud deployment automation (can be added as a later phase).
