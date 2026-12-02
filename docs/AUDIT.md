# Production Audit

| Requirement | Current implementation | Evidence | Status | Required fix |
|---|---|---|---|---|
| Campaign workflow | Dashboard, create, upload, process, prompt, leads, summary, export | app/page.tsx; API routes | IMPLEMENTED BUT UNTESTED | Live browser Playwright run |
| Neon PostgreSQL | Neon implementation with schema and owner token; JSON only explicit dev fallback | lib/store.ts | BLOCKED | Configure real DATABASE_URL |
| Real LLM | OpenAI integration and strict structured output; production requires key | lib/llm.ts | BLOCKED | Configure real OPENAI_API_KEY |
| ICP prompt generation | Real OpenAI generation; mock mode only in explicit tests | upload route | IMPLEMENTED BUT UNTESTED | Real provider approval |
| Editable prompts | Persisted and reused by later qualification | app/page.tsx; PATCH route | VERIFIED |
| Preprocessing | Blank, whitespace, malformed, duplicate handling | lib/qualification.ts; tests | VERIFIED |
| Personal emails | All listed providers and exact-provider exception | lib/qualification.ts; tests | VERIFIED |
| Public-suffix domains | tldts and subdomain/path handling | lib/qualification.ts; tests | VERIFIED |
| Name cleaning | Prefix, symbols, multi-word behavior | lib/qualification.ts; tests | VERIFIED |
| Company cleaning | Headlines and legal suffixes | lib/qualification.ts; tests | VERIFIED |
| Company/title gating | Company pass required before title batch | process route | VERIFIED |
| Cache | Prompt/payload/model SHA-256 cache keys | lib/llm.ts | IMPLEMENTED BUT UNTESTED |
| Durable jobs | Job state/checkpoint tables and pause/resume routes | lib/store.ts | PARTIAL | Managed worker/queue for Vercel |
| Browser refresh | Campaign status persisted and UI polling | app/page.tsx | IMPLEMENTED BUT UNTESTED |
| 10,000 leads | Bounded batch and in-memory mock benchmark | scripts/benchmark.ts | IMPLEMENTED BUT UNTESTED |
| User isolation | HttpOnly anonymous owner cookie and owner-scoped queries | API routes; lib/store.ts | IMPLEMENTED BUT UNTESTED |
| Automated tests | 46 deterministic unit tests | tests/ | VERIFIED |
| Public deployment | Next.js/Vercel-compatible APIs | build output | IMPLEMENTED BUT UNTESTED |

## Live execution findings

- Neon live `SELECT 1` verified database `neondb`.
- Gemini `gemini-2.5-flash` live connectivity verified with HTTP 200.
- The official 337-row sample was processed with real Gemini and persisted in Neon.
- Live final results: 114 blank, 6 malformed, 7 duplicate, 210 remaining, 35 company fit, 175 company no-fit, 20 title fit, 15 title no-fit, 0 personal-email drops, 1 domain mismatch, 19 qualified.
- Exported rows were exactly 19, matching final-qualified persistence.
- Campaign restart reopened the completed campaign with all 337 leads.
- Playwright, durable external worker, and public deployment remain pending.
