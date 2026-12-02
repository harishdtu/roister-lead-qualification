# Architecture

The application is a Next.js TypeScript app with API routes and an anonymous owner-scoped campaign model.

- CSV parsing uses bounded input and row-level validation.
- ICP PDF text is extracted with `pdf-parse`.
- OpenAI generates editable ICP prompts and structured company/title decisions.
- Lead/company/title batches are cache-keyed and bounded.
- Neon PostgreSQL stores campaigns, leads, cache entries, and processing jobs when configured.
- Explicit development fallback to local JSON is disabled by default.
- Vercel serverless hosting is compatible, but long jobs require an external worker or queue for reliable production durability.
