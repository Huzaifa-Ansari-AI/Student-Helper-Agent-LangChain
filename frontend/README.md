# Frontend (Phase 2)

Next.js App Router foundation and app shell for the Student Helper Agent.

## Stack
- Next.js (App Router)
- TypeScript (strict)
- Tailwind CSS v4
- ESLint (Next.js config)
- Node built-in test runner (no extra test dependency)

## Local commands

```bash
npm install
npm run dev
npm test
npm run lint
npm run build
```

## Current scope
- FE-001: design tokens for light/dark themes (UI-001).
- FE-002: responsive app shell, desktop sidebar, mobile drawer, bottom navigation,
  header controls, active states, keyboard support, and persisted theme preference.
- Later FE tasks implement page contents and backend API integration.

## Notes
- The frontend never stores provider API keys or calls LLM providers directly.
- `NEXT_PUBLIC_API_BASE_URL` in `.env.example` is a non-secret placeholder for FE-003+.
- Route files under `app/` are placeholders only until their assigned FE tasks.
