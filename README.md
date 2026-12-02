# Roister Lead Qualification

Live application: https://roister-lead-qualification-nu.vercel.app
Public repository: https://github.com/harishdtu/roister-lead-qualification

Roister is a campaign-based lead qualification app. Upload a leads CSV and an ICP PDF, generate and edit company/title qualification prompts, process with a configured LLM, inspect results, and export qualified leads.

![Production acceptance workflow with synthetic data](docs/screenshots/production-acceptance.png)

The screenshot shows a synthetic seven-row production acceptance run; it contains no live lead records.

## Architecture

```mermaid
flowchart LR
  Browser[Browser UI] --> Next[Next.js app and API routes]
  Next --> Neon[(Neon PostgreSQL)]
  Next --> Gemini[Gemini API]
  Next --> Cache[Qualification cache in Neon]
  Next --> Browser
```

The browser handles campaign creation, uploads, prompt editing, progress polling, filtering, and CSV downloads. Next.js API routes perform CSV/PDF parsing, preprocessing, Gemini qualification, and persistence. Campaigns, leads, processing checkpoints, usage counters, and cache entries are stored in Neon PostgreSQL.

## Local setup

Requirements: Node.js 20+ and npm.

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Open http://localhost:3000. Set `DATABASE_URL` and at least one real provider API key in `.env.local` for live processing. `LOCAL_JSON_FALLBACK=true` is for local development only and does not provide production persistence.

### Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Neon/PostgreSQL connection string |
| `GEMINI_API_KEY` | Gemini API key; production uses Gemini when configured |
| `GEMINI_MODEL` | Gemini model (verified with `gemini-2.5-flash`) |
| `OPENAI_API_KEY` | Optional OpenAI provider key |
| `OPENAI_MODEL` | Optional OpenAI model |
| `LLM_PROVIDER` | `gemini`, `openai`, or explicit test-only `mock` |
| `LLM_BATCH_SIZE` | Qualification batch size; clamped to 1-50 |
| `LLM_TIMEOUT_MS` | Provider request timeout |
| `LOCAL_JSON_FALLBACK` | Set to `true` only for local JSON-store development |

Never commit `.env.local` or provider credentials.

## Large dataset handling and public limits

- One CSV upload is limited to 3 MB, one PDF to 1 MB, and the combined request to 4 MB.
- Imports are limited to 5,000 rows per campaign.
- Qualification uses batches of up to 50 and caches results by prompt, input, and model.
- Per anonymous browser-owner token, production limits are 10 campaigns/day, 20 uploads/day, and 100 real LLM requests/day. These are session-level limits, not identity verification; clearing browser storage can create a new token.
- Processing runs synchronously inside a Vercel API request. The row cap and batching do not guarantee that a 5,000-row job will finish within serverless execution limits. A durable background worker and verified recovery after browser closure are not implemented.

The benchmark figures in [docs/BENCHMARKS.md](docs/BENCHMARKS.md) use a deterministic mock provider and synthetic in-memory data. They are not Gemini, Neon, or production throughput; in particular, the mock figure of 99,537 rows/sec is not a real-provider claim.

## Verified results

- Production positive fixture: 7 imported; 1 blank, 1 malformed, and 1 duplicate email removed; 4 remained; 3 company-fit / 1 company-no-fit; 2 title-fit / 1 title-no-fit; 0 personal-email drops; 1 domain mismatch; 1 qualified lead.
- Reconciliation: `7 - 1 - 1 - 1 = 4`; `4 = 3 + 1`; `3 = 2 + 1`; `2 = 0 + 1 + 1`.
- The one genuinely qualified synthetic lead was persisted to Neon and the production CSV export contained exactly one row.
- The production workflow used real Gemini and Neon. A known-good official ICP PDF generated prompts; generic criteria for U.S. market research/consulting companies (20-200 employees) and director/CMO titles were then supplied through the editable prompt UI without naming test records. The generated synthetic PDF fixture did not parse successfully.
- The browser acceptance run verified campaign creation, CSV and official ICP PDF upload, generated prompt visibility/editing, processing progress, filtering, CSV download, refresh persistence, and reopening an earlier campaign. No layout overflow was observed at 1440px or 390px. The final deployed page loaded its branded icon with no console errors or failed resources.
- The official 337-row production sample was separately processed with real Gemini and Neon: 19 qualified leads were persisted and the CSV export contained 19 rows.
- Deterministic suite: 46 tests passed. Lint, typecheck, and production build passed.

See [docs/SUBMISSION.md](docs/SUBMISSION.md), [docs/TEST_REPORT.md](docs/TEST_REPORT.md), and [docs/AUDIT.md](docs/AUDIT.md) for evidence and limitations.
