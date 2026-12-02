# Roister Lead Qualification

Public demo: https://roister-lead-qualification-nu.vercel.app

A Next.js and TypeScript lead qualification application built for the roister assignment. It imports CSV leads, extracts an uploaded ICP PDF, runs preprocessing and fit checks, stores the qualified list, and exports it as CSV.

## Architecture

- React UI with campaign dashboard, workflow, editable prompts, table, and summary views.
- Next.js API routes provide campaign, upload, processing, prompt, lead, and export operations.
- The qualification engine validates emails, removes duplicates, applies company/title fit rules, cleans names and company names, checks personal mailbox and domain matching, and generates qualified export data.
- Processing uses bounded batches and incremental progress updates so large CSVs can be handled without blocking the browser.
- PostgreSQL via `DATABASE_URL` (Neon-compatible) is used when configured. Development falls back to an on-disk JSON store.

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

Set `DATABASE_URL` to a real Neon PostgreSQL URL. For live Gemini processing, set `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-2.5-flash`; OpenAI remains supported through `OPENAI_API_KEY`. The app fails clearly if credentials are missing and never substitutes heuristics or mock AI in production.

## Deployment

Deploy to Vercel and set `DATABASE_URL` and optional `OPENAI_API_KEY` environment variables.
